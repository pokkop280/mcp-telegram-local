#!/usr/bin/env node
import "./suppress-warnings.js"; // must come before any gramjs import
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { authorize, ensureConfig } from "./auth.js";
import { registerTools } from "./tools.js";
import { registerResources } from "./resources.js";
import { TelegramManager, logoutAndClear } from "./client.js";
import { addClient, claudeConfigSnippet, clientCommand, type ClientName } from "./clients.js";
import { startWebUi } from "./web.js";
import { printMtprotoNote } from "./notice.js";
import {
  getConfig,
  getSession,
  hasSession,
  clearConfig,
  PATHS,
} from "./storage.js";

const VERSION = "1.1.0";

/** The JSON snippet a user pastes into their Claude Code MCP config. */
function printClaudeConfig(): void {
  console.log("\nAdd this to your Claude Code MCP config:\n");
  console.log(JSON.stringify(claudeConfigSnippet(), null, 2));
  console.log(`\nTerminal commands:\n  ${clientCommand("claude")}\n  ${clientCommand("codex")}\n`);
}

async function configureClient(client: ClientName): Promise<boolean> {
  const result = await addClient(client);
  console.log(result.message);
  if (!result.ok) console.log(clientCommand(client));
  return result.ok;
}

function printHelp(): void {
  const npx = "node dist/index.js";
  console.log(`mcp-telegram-local v${VERSION} — use Telegram in Codex and Claude Code
  Uses MTProto (gramjs) — the same protocol as official Telegram apps.
  All data stays local: ~/.mcp-telegram/ — nothing is sent outside Telegram's servers.

Commands:
  ${npx} ui           Open the setup panel for Codex and Claude Code
  ${npx} auth         Log in via terminal (phone or QR) + auto-add to Claude Code
  ${npx} status       Check whether a valid session exists
  ${npx} add_mcp codex|claude  Register the server (defaults to Claude Code)
  ${npx} logout       Sign out of Telegram and delete saved session
  ${npx} delete_key   Delete api_id / api_hash and sign out (full reset)
  ${npx} config       Print the Claude Code config JSON snippet
  ${npx} serve        Force MCP server mode on stdio (used by Claude internally)
  ${npx} help         Show this help

Getting started:
  1. Run:  ${npx} ui
  2. Enter your api_id / api_hash from https://my.telegram.org
  3. Log in via QR code or phone number
  4. Connect your client in the panel

Files (local only, never uploaded except to Telegram):
  ${PATHS.config}
  ${PATHS.session}
`);
}

/** Run the MCP server over stdio. Requires an existing, valid session. */
async function runServer(): Promise<void> {
  // CRITICAL: stdout is the JSON-RPC channel. Route any stray library logging
  // (gramjs, etc.) to stderr so it can't corrupt the protocol stream.
  console.log = (...args: unknown[]) => console.error(...args);

  const authHint = "Open the local setup panel: node dist/index.js ui";
  const config = getConfig();
  if (!config) {
    console.error(`mcp-telegram: no API credentials found. ${authHint}`);
    process.exit(1);
  }
  if (!hasSession()) {
    console.error(`mcp-telegram: not logged in. ${authHint}`);
    process.exit(1);
  }

  const mgr = new TelegramManager(getSession(), config);
  await mgr.connect();
  if (!(await mgr.isAuthorized())) {
    console.error(`mcp-telegram: saved session is invalid/expired. ${authHint}`);
    await mgr.disconnect();
    process.exit(1);
  }

  const server = new McpServer({ name: "mcp-telegram", version: VERSION });
  registerTools(server, mgr);
  registerResources(server, mgr);

  const shutdown = async () => {
    await mgr.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`mcp-telegram v${VERSION} connected over stdio.`);
}

/** Interactive path when a human runs the bare command in a terminal. */
async function interactiveSetup(): Promise<void> {
  const config = await ensureConfig();

  if (!hasSession()) {
    await authorize();
  } else {
    const mgr = new TelegramManager(getSession(), config);
    await mgr.connect();
    if (!(await mgr.isAuthorized())) {
      await mgr.disconnect();
      console.log("Saved session is no longer valid — let's re-authorize.\n");
      await authorize();
    } else {
      const me = (await mgr.client.getMe()) as {
        firstName?: string;
        username?: string;
      };
      console.log(
        `✓ Logged in as ${me.firstName ?? ""}${
          me.username ? ` (@${me.username})` : ""
        }. Session is valid.`
      );
      await mgr.disconnect();
    }
  }

  // Register with Claude Code automatically (idempotent).
  await configureClient("claude");
}

async function printStatus(): Promise<void> {
  printMtprotoNote();
  console.log();
  const config = getConfig();
  if (!config) {
    console.log("✗ No API credentials. Run: npm start  (or: npm run auth)");
    return;
  }
  if (!hasSession()) {
    console.log("✗ Not logged in. Run: npm start  (or: npm run auth)");
    return;
  }
  const mgr = new TelegramManager(getSession(), config);
  await mgr.connect();
  const okAuth = await mgr.isAuthorized();
  if (okAuth) {
    const me = (await mgr.client.getMe()) as { firstName?: string; username?: string };
    console.log(
      `✓ Authorized as ${me.firstName ?? ""}${me.username ? ` (@${me.username})` : ""}.`
    );
  } else {
    console.log("✗ Session expired. Run: npm run auth");
  }
  await mgr.disconnect();
}

async function main(): Promise<void> {
  const cmd = process.argv[2];

  switch (cmd) {
    case "ui":
    case "panel":
    case "setup":
      await startWebUi({ open: process.argv[3] !== "--no-open" });
      return;

    case "quick_start":
    case "quickstart":
      // The fastest path is now the web panel.
      await startWebUi();
      return;

    case "auth":
    case "login":
      await authorize();
      await configureClient("claude");
      return;

    case "add_mcp":
    case "add": {
      printMtprotoNote();
      console.log();
      const client = process.argv[3] ?? "claude";
      if (client !== "claude" && client !== "codex") throw new Error("Client must be codex or claude.");
      if (!(await configureClient(client))) process.exitCode = 1;
      return;
    }

    case "logout":
      printMtprotoNote();
      console.log();
      await logoutAndClear(getConfig());
      console.log("✓ Signed out of Telegram and deleted the local session.");
      console.log("  Run `npm start` (or `npm run auth`) to log in again.");
      return;

    case "delete_key":
    case "delete_keys":
    case "reset":
      printMtprotoNote();
      console.log();
      await logoutAndClear(getConfig());
      clearConfig();
      console.log("✓ Deleted API credentials (api_id / api_hash) and signed out.");
      console.log("  Run `npm start` to set everything up again.");
      return;

    case "config":
      printClaudeConfig();
      return;

    case "status":
      await printStatus();
      return;

    case "serve":
      await runServer();
      return;

    case "help":
    case "--help":
    case "-h":
      printHelp();
      return;

    case undefined:
      // No command: act as a server when piped (Claude Code), or show help.
      if (process.stdin.isTTY) {
        printHelp();
      } else {
        await runServer();
      }
      return;

    default:
      console.error(`Unknown command: ${cmd}\n`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  // @inquirer throws this when the user hits Ctrl+C at a prompt.
  if (err?.name === "ExitPromptError") {
    console.error("\nCancelled.");
    process.exit(130);
  }
  console.error("mcp-telegram error:", err?.message ?? err);
  process.exit(1);
});
