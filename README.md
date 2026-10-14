# polyexec

> Isolated multi-language **code execution** + context-isolated **web knowledge base** for Claude Code — as a single stdio MCP server. **Zero native dependencies. Windows-first.**

`polyexec` runs `js` / `python` / `shell` in throwaway processes and lets you fetch web pages into a local FTS5/BM25 index — so raw page bytes stay **out of your context window** and you query only the snippets you need.

- **Zero native deps** — uses Node 22's built-in `node:sqlite` (FTS5). No `better-sqlite3`, no build toolchain.
- **Single stdio server** — one process per session. No background daemons, no zombie accumulation.
- **Windows-first** — auto-detects PowerShell 7/7.5/6 and Git Bash across multiple install paths; falls back to `cmd.exe`.
- **5 files, ≤100 lines each** — small enough to read, own, and audit.

## Install

```
/plugin marketplace add <path-or-repo-url>
/plugin install polyexec@ai-blink-polyexec
```

On first session a `SessionStart` hook installs the lone runtime dependency
(`@modelcontextprotocol/sdk`) into the plugin directory — no manual build step.
The KB database is stored in the plugin's persistent data dir
(`${CLAUDE_PLUGIN_DATA}/kb.db`), so it survives plugin updates.

**Requirements:** Node 22.5+ (for built-in `node:sqlite`). Python/shell tools use
whatever interpreters are already on `PATH`.

## Tools

| Tool | Purpose |
|------|---------|
| `exec_code(language, code, timeout_ms?)` | Run one snippet (`javascript`/`python`/`shell`) in an isolated process. |
| `exec_batch(commands[])` | Run many snippets in parallel (max 4 concurrent, 2-min total cap). |
| `fetch_index(url, source?)` | Fetch a URL → text → index into the FTS5 KB. Raw bytes never enter context. |
| `search(queries[], source?, limit?)` | BM25 search over the KB. Returns matching **snippets**, not full pages. |
| `kb_stats()` | Show indexed sources and chunk counts. |

### Examples

```jsonc
// exec_code — isolated run
{ "language": "python", "code": "print(sum(range(100)))" }
// → { "stdout": "4950\n", "stderr": "", "exitCode": 0, "durationMs": 42 }

// exec_batch — parallel
{ "commands": [
  { "label": "node-ver", "language": "javascript", "code": "console.log(process.version)" },
  { "label": "ps-date",  "language": "shell",      "code": "Get-Date -Format o" }
] }

// fetch_index → search — context-isolated research
{ "url": "https://example.com/spec", "source": "spec" }
{ "queries": ["timeout handling", "retry policy"], "source": "spec", "limit": 5 }

// kb_stats
{}  // → [ { "source": "spec", "chunks": 12 } ]
```

## How context isolation works

`fetch_index` downloads a page, strips HTML to text, splits it into ~1500-char
chunks, and stores them in an FTS5 table. **The full page is never returned to the
model** — only the `{url, source, chunks, bytes}` summary. Later, `search` returns
BM25-ranked snippets. You pull in kilobytes of relevant text instead of megabytes
of raw HTML.

## vs. context-mode (measured)

| Aspect | context-mode | **polyexec** |
|--------|--------------|--------------|
| Windows shell detection | hard-coded paths | pwsh 7/7.5/6 + Git Bash multi-path probe, `cmd.exe` fallback |
| Process accumulation | server piles up per session → **12 zombies measured** (npm-global + plugin double entry point) | single stdio server |
| Native dependencies | build-dependent | **0** (`node:sqlite` built in) |
| WebFetch behavior | force-redirects WebFetch, blocking ordinary fetch | optional, opt-in indexing via `fetch_index` only |
| Code size | large bundle | **5 files, ≤100 lines each** — own it, audit it |

## Design

- `src/index.ts` — MCP server + `exec_code` / `exec_batch` tool registration
- `src/runtime.ts` — runtime/shell discovery (Windows-first)
- `src/executor.ts` — isolated `spawnSync` execution (temp file, 4 MB cap, timeout)
- `src/pool.ts` — bounded-concurrency parallel runner
- `src/store.ts` — FTS5/BM25 store over `node:sqlite`
- `src/fetch.ts` — fetch → HTML-to-text → chunk → sanitize
- `src/kb-tools.ts` — `fetch_index` / `search` / `kb_stats` registration

Build from source: `npm install && npm run build` (output in `dist/`).

## License

**Free for personal use only.** Individuals may use this software free of charge for personal, non-commercial purposes.

Use by or on behalf of a company, organization or client, any commercial use, redistribution or sale, and modifying or publishing derivative works require the author's permission. Please email [ikseon@blinklabs.co.kr](mailto:ikseon@blinklabs.co.kr) to discuss. The source code is viewable for reference only.

Copyright © 2026 Ikseon Jang (BlinkLabs). All rights reserved. See [LICENSE](LICENSE). Versions released under the MIT License before 2026-10-15 remain available under the terms they were received under.
