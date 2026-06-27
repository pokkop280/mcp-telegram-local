import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { input, password, select } from "@inquirer/prompts";
import qrcode from "qrcode-terminal";
import { silentLogger } from "./client.js";
import { printPrivacyBanner } from "./notice.js";
import {
  getConfig,
  saveConfig,
  getSession,
  saveSession,
  PATHS,
  type AppConfig,
} from "./storage.js";

/**
 * Interactive, terminal-only authorization flow.
 *
 * Runs when the user invokes `mcp-telegram auth` (or on the very first
 * `mcp-telegram` in a TTY). All output here goes to the console because we
 * are NOT acting as an MCP server in this mode.
 */

/** Ask for api_id / api_hash the first time, explaining where to get them. */
export async function ensureConfig(): Promise<AppConfig> {
  const existing = getConfig();
  if (existing) return existing;

  console.log(`
┌─ Telegram API credentials (one-time setup) ──────────────────────────┐
│ Get your own api_id / api_hash from Telegram:                        │
│   1. Open https://my.telegram.org and log in with your phone number │
│   2. Click "API development tools"                                  │
│   3. Create an app (any title & short name)                         │
│   4. Copy the api_id (a number) and api_hash (a long string)        │
└──────────────────────────────────────────────────────────────────────┘
`);

  const apiId = Number(
    await input({
      message: "api_id:",
      validate: (v) => (/^\d+$/.test(v.trim()) ? true : "api_id must be a number"),
    })
  );
  const apiHash = (
    await input({
      message: "api_hash:",
      validate: (v) => (v.trim().length >= 8 ? true : "api_hash looks too short"),
    })
  ).trim();

  const cfg: AppConfig = { apiId, apiHash };
  saveConfig(cfg);
  console.log(`✓ Saved credentials to ${PATHS.config}\n`);
  return cfg;
}

/** Build a connected client from the stored (possibly empty) session. */
async function createClient(config: AppConfig): Promise<TelegramClient> {
  const client = new TelegramClient(
    new StringSession(getSession()),
    config.apiId,
    config.apiHash,
    { connectionRetries: 5, baseLogger: silentLogger() }
  );
  await client.connect();
  return client;
}

async function loginWithPhone(client: TelegramClient): Promise<void> {
  await client.start({
    phoneNumber: async () =>
      (await input({ message: "Phone number (with country code, e.g. +1234567890):" })).trim(),
    phoneCode: async () =>
      (await input({ message: "Login code (Telegram sends it to your other devices):" })).trim(),
    password: async () =>
      await password({ message: "2FA password (press Enter if you have none):", mask: "*" }),
    onError: (err) => {
      console.error("Login error:", (err as Error).message ?? err);
    },
  });
}

async function loginWithQr(client: TelegramClient, config: AppConfig): Promise<void> {
  console.log(
    "\nOn another device: Telegram → Settings → Devices → Link Desktop Device, then scan:\n"
  );
  let pwAttempts = 0;
  await client.signInUserWithQrCode(
    { apiId: config.apiId, apiHash: config.apiHash },
    {
      qrCode: async (code) => {
        const token = (code.token as Buffer).toString("base64url");
        qrcode.generate(`tg://login?token=${token}`, { small: true });
        console.log("\nWaiting for the QR code above to be scanned…\n");
      },
      password: async (hint?: string) =>
        await password({
          message: `Two-Step Verification (cloud) password${hint ? ` [hint: ${hint}]` : ""}:`,
          mask: "*",
        }),
      onError: async (err) => {
        const msg = (err as Error).message ?? String(err);
        // A wrong 2FA password is recoverable: returning false makes gramjs
        // loop and re-prompt instead of aborting the whole login.
        if (/PASSWORD_HASH_INVALID/i.test(msg)) {
          pwAttempts += 1;
          if (pwAttempts >= 3) {
            console.error(
              "✗ Wrong 2FA password 3 times — aborting. Re-run `npm run auth` and try again."
            );
            return true;
          }
          console.error("✗ Wrong 2FA password — let's try once more.");
          return false;
        }
        console.error("QR login error:", msg);
        return true; // stop on genuinely fatal errors
      },
    }
  );
}

/** Full interactive authorization. Saves the session on success. */
export async function authorize(): Promise<void> {
  printPrivacyBanner();
  const config = await ensureConfig();
  const client = await createClient(config);

  if (await client.checkAuthorization()) {
    console.log("✓ Already authorized — your saved session is still valid.");
    saveSession(client.session.save() as unknown as string);
    await client.disconnect();
    return;
  }

  const method = await select({
    message: "How would you like to log in?",
    choices: [
      { name: "QR code  (scan from another Telegram device)", value: "qr" },
      { name: "Phone number + login code", value: "phone" },
    ],
  });

  if (method === "qr") await loginWithQr(client, config);
  else await loginWithPhone(client);

  saveSession(client.session.save() as unknown as string);

  const me = (await client.getMe()) as { firstName?: string; username?: string };
  console.log(
    `\n✓ Logged in as ${me.firstName ?? ""}${
      me.username ? ` (@${me.username})` : ""
    }.\n✓ Session saved to ${PATHS.session}\n`
  );
  await client.disconnect();
}
