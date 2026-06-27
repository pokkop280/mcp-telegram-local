import { spawnSync } from "node:child_process";

/**
 * Helpers for wiring this server into Claude Code.
 * Uses `npx mcp-telegram-local serve` so the published npm package is invoked
 * directly — no hardcoded local path needed.
 */

export function claudeConfigSnippet() {
  return {
    mcpServers: {
      telegram: { command: "npx", args: ["mcp-telegram-local", "serve"] },
    },
  };
}

function printManual(): void {
  console.log("\nAdd it to Claude Code manually — run:");
  console.log("  claude mcp add --scope user telegram -- npx mcp-telegram-local serve");
  console.log("\n…or paste this into your Claude Code MCP config:\n");
  console.log(JSON.stringify(claudeConfigSnippet(), null, 2));
  console.log();
}

/**
 * Register the server with Claude Code via its own CLI (`claude mcp add`).
 * Returns a structured result (used by the web UI). Idempotent.
 */
export function runClaudeAdd(): { ok: boolean; message: string } {
  const cmd = "claude mcp add --scope user telegram -- npx mcp-telegram-local serve";
  const res = spawnSync(cmd, { encoding: "utf8", shell: true });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();

  if (!res.error && res.status === 0) {
    return {
      ok: true,
      message: 'Registered "telegram" in Claude Code. Restart Claude Code, then type /mcp.',
    };
  }
  if (/already exists/i.test(out)) {
    return {
      ok: true,
      message: '"telegram" is already registered in Claude Code — just restart Claude Code.',
    };
  }
  return {
    ok: false,
    message:
      "Couldn't add automatically (the `claude` CLI wasn't found). Use the manual config below." +
      (out ? ` (${out.split("\n")[0]})` : ""),
  };
}

/** CLI wrapper around runClaudeAdd: prints the outcome (+ manual fallback). */
export function addToClaude(): boolean {
  const r = runClaudeAdd();
  console.log(`${r.ok ? "✓" : "ℹ"} ${r.message}`);
  if (!r.ok) printManual();
  return r.ok;
}

// Keep ENTRY export for any remaining callers (index.ts help text uses PATHS directly now)
export const ENTRY = "npx mcp-telegram-local serve";
