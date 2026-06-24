import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
const isWin = process.platform === "win32";
function exists(cmd) {
    try {
        execSync(isWin ? `where ${cmd}` : `command -v ${cmd}`, { stdio: "pipe" });
        return true;
    }
    catch {
        return false;
    }
}
function findPython() {
    for (const cmd of ["python3", "python", "py"]) {
        if (exists(cmd))
            return cmd;
    }
    return null;
}
function findShell() {
    if (isWin) {
        // pwsh: 여러 버전 경로 시도
        const pwshPaths = [
            "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
            "C:\\Program Files\\PowerShell\\7.5\\pwsh.exe",
            "C:\\Program Files\\PowerShell\\6\\pwsh.exe",
        ];
        for (const p of pwshPaths) {
            if (existsSync(p))
                return p;
        }
        if (exists("pwsh"))
            return "pwsh";
        if (exists("powershell"))
            return "powershell";
        // Git Bash: 여러 경로 시도
        const bashPaths = [
            "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
            "C:\\Program Files (x86)\\Git\\usr\\bin\\bash.exe",
        ];
        for (const p of bashPaths) {
            if (existsSync(p))
                return p;
        }
        return "cmd.exe";
    }
    return exists("bash") ? "bash" : "sh";
}
let _runtimes = null;
export function getRuntimes() {
    if (_runtimes)
        return _runtimes;
    _runtimes = {
        javascript: process.execPath,
        python: findPython(),
        shell: findShell(),
    };
    return _runtimes;
}
export function ext(lang) {
    return { javascript: ".mjs", python: ".py", shell: isWin ? ".ps1" : ".sh" }[lang];
}
export function buildCmd(lang, filePath, runtimes) {
    switch (lang) {
        case "javascript": return [runtimes.javascript, filePath];
        case "python":
            if (!runtimes.python)
                throw new Error("Python not available");
            return [runtimes.python, filePath];
        case "shell": {
            const sh = runtimes.shell;
            if (sh.endsWith("pwsh.exe") || sh === "powershell") {
                return [sh, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", filePath];
            }
            if (sh === "cmd.exe")
                return [sh, "/d", "/s", "/c", filePath];
            return [sh, filePath];
        }
    }
}
