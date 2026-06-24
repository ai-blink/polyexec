import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { homedir } from "node:os";
import { join } from "node:path";
import { Store } from "./store.js";
import { fetchText, chunk, sanitizeQuery } from "./fetch.js";

const DB_PATH =
  process.env.EXEC_SERVER_DB ??
  join(homedir(), ".claude", "tools", "exec-server", "data", "kb.db");

/** context-mode의 fetch→index→search 컨텍스트 격리 도구를 등록한다. */
export function registerKbTools(server: McpServer): void {
  server.tool(
    "fetch_index",
    "Fetch a URL, convert to text, and index into the FTS5 KB. Raw bytes stay out of context — query later with `search`.",
    {
      url: z.string().url(),
      source: z.string().optional().describe("Tag for grouping/filtering (default: hostname)"),
    },
    async ({ url, source }) => {
      const { text, bytes, contentType } = await fetchText(url);
      const chunks = chunk(text);
      const src = source ?? new URL(url).hostname;
      const store = new Store(DB_PATH);
      const n = store.insert(src, url, chunks);
      store.close();
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ url, source: src, chunks: n, bytes, chars: text.length, contentType }),
        }],
      };
    },
  );

  server.tool(
    "search",
    "Search the indexed KB (BM25 ranking). Returns matching snippets, not full pages.",
    {
      queries: z.array(z.string()).min(1).max(10),
      source: z.string().optional().describe("Filter by source tag"),
      limit: z.number().optional().describe("Max hits per query (default 5)"),
    },
    async ({ queries, source, limit }) => {
      const store = new Store(DB_PATH);
      const results = queries.map((q) => ({
        query: q,
        hits: store.search(sanitizeQuery(q), limit ?? 5, source),
      }));
      store.close();
      return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
    },
  );

  server.tool(
    "kb_stats",
    "Show indexed sources and chunk counts in the KB.",
    {},
    async () => {
      const store = new Store(DB_PATH);
      const stats = store.stats();
      store.close();
      return { content: [{ type: "text", text: JSON.stringify(stats, null, 2) }] };
    },
  );
}
