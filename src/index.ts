import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { execCode } from "./executor.js";
import { runPool } from "./pool.js";
import { Language } from "./runtime.js";
import { registerKbTools } from "./kb-tools.js";

const server = new McpServer({
  name: "polyexec",
  version: "1.0.0",
});

const LANGS = ["javascript", "python", "shell"] as const;

server.tool(
  "exec_code",
  "Execute code in an isolated process and return stdout/stderr",
  {
    language: z.enum(LANGS).describe("Runtime language"),
    code: z.string().describe("Code to execute"),
    timeout_ms: z.number().optional().describe("Timeout in ms (default 30000)"),
  },
  async ({ language, code, timeout_ms }) => {
    const result = execCode(language as Language, code, timeout_ms);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

const BatchItemSchema = z.object({
  label: z.string(),
  language: z.enum(LANGS),
  code: z.string(),
  timeout_ms: z.number().optional(),
});

const BATCH_TOTAL_TIMEOUT_MS = 120_000; // 배치 전체 최대 2분

server.tool(
  "exec_batch",
  "Execute multiple code snippets in parallel (max 4 concurrent, 2min total timeout)",
  {
    commands: z.array(BatchItemSchema).min(1).max(20),
  },
  async ({ commands }) => {
    const batchDeadline = Date.now() + BATCH_TOTAL_TIMEOUT_MS;
    const jobs = commands.map((cmd) => ({
      run: async () => {
        const remaining = batchDeadline - Date.now();
        if (remaining <= 0) {
          return { label: cmd.label, stdout: "", stderr: "[batch timeout]", exitCode: 1, durationMs: 0 };
        }
        const perTimeout = Math.min(cmd.timeout_ms ?? 30_000, remaining);
        return { label: cmd.label, ...execCode(cmd.language as Language, cmd.code, perTimeout) };
      },
    }));
    const settled = await runPool(jobs, 4);
    const results = settled.map((s, i) =>
      s.status === "fulfilled"
        ? s.value
        : { label: commands[i].label, stdout: "", stderr: String((s as PromiseRejectedResult).reason), exitCode: 1, durationMs: 0 },
    );
    return {
      content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
  },
);

registerKbTools(server);

const transport = new StdioServerTransport();
await server.connect(transport);
