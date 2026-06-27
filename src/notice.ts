import { CONFIG_DIR } from "./storage.js";

/**
 * English security/privacy notices printed to the terminal. Reused by the CLI
 * commands and the web panel so the same message is shown everywhere.
 */

/** Full, one-time banner shown before an interactive login. */
export function printPrivacyBanner(): void {
  console.log(`
🔒 How this works (read once):
   • Everything goes through MTProto — Telegram's own encrypted protocol, the
     same one the official Telegram apps use. Traffic between this machine and
     Telegram's servers is encrypted; this is a normal Telegram device login.
   • 100% local. Your api keys, login session and messages stay only on THIS
     computer (${CONFIG_DIR}, file mode 600) and are never
     sent anywhere except Telegram's own servers. Claude reads them through this
     local process — nothing is uploaded to Anthropic or anyone else.
`);
}

/** Compact note printed by the panel and the other commands. */
export function printMtprotoNote(): void {
  console.log(
    "🔒 Security: all Telegram traffic uses MTProto — Telegram's encrypted protocol.\n" +
      "   Everything (this panel and the MCP server) runs locally. Your api keys,\n" +
      `   session and messages stay in ${CONFIG_DIR}\n` +
      "   and are never sent anywhere except Telegram's own servers."
  );
}
