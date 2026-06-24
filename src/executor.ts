import { spawnSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Language, ext, buildCmd, getRuntimes } from "./runtime.js";

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export function execCode(
  lang: Language,
  code: string,
  timeoutMs = 30_000,
): ExecResult {
  const runtimes = getRuntimes();
  const filePath = join(tmpdir(), `exec-server-${randomUUID()}${ext(lang)}`);
  writeFileSync(filePath, code, "utf8");

  const start = Date.now();
  try {
    const cmd = buildCmd(lang, filePath, runtimes);
    const MAX_BYTES = 4 * 1024 * 1024; // 4MB — 초과분은 잘리지 않고 오류 반환
    const result = spawnSync(cmd[0], cmd.slice(1), {
      timeout: timeoutMs,
      encoding: "utf8",
      maxBuffer: MAX_BYTES,
    });
    const timedOut = result.error?.message?.includes("ETIMEDOUT") || result.signal === "SIGTERM";
    return {
      stdout: result.stdout ?? "",
      stderr: timedOut
        ? `[timeout after ${timeoutMs}ms]`
        : (result.stderr ?? (result.error?.message ?? "")),
      exitCode: result.status ?? (result.error ? 1 : 0),
      durationMs: Date.now() - start,
    };
  } finally {
    try { unlinkSync(filePath); } catch { /* ignore */ }
  }
}
