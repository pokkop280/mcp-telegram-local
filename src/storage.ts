import { homedir } from "node:os";
import { join } from "node:path";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  chmodSync,
} from "node:fs";

/**
 * Local, on-disk storage for the user's Telegram credentials and session.
 *
 * Everything lives under `~/.mcp-telegram/`:
 *   - config.json   { apiId, apiHash }     (from my.telegram.org)
 *   - session.json  { session }            (gramjs StringSession)
 *
 * Nothing here is ever sent anywhere except to Telegram's own servers by the
 * MTProto client. These files are the equivalent of being logged in, so they
 * are written with restrictive (0600) permissions where the OS supports it.
 */

export interface AppConfig {
  apiId: number;
  apiHash: string;
}

export interface SessionData {
  session: string;
}

export const CONFIG_DIR = join(homedir(), ".mcp-telegram");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const SESSION_PATH = join(CONFIG_DIR, "session.json");

function ensureDir(): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

function writeSecure(path: string, data: unknown): void {
  ensureDir();
  writeFileSync(path, JSON.stringify(data, null, 2), { mode: 0o600 });
  // chmod again in case the file already existed with looser perms.
  try {
    chmodSync(path, 0o600);
  } catch {
    /* best effort — Windows / some filesystems ignore POSIX perms */
  }
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

// ---- config (api_id / api_hash) -------------------------------------------

export function getConfig(): AppConfig | null {
  const cfg = readJson<AppConfig>(CONFIG_PATH);
  if (!cfg || !cfg.apiId || !cfg.apiHash) return null;
  return cfg;
}

export function saveConfig(config: AppConfig): void {
  writeSecure(CONFIG_PATH, config);
}

export function hasConfig(): boolean {
  return getConfig() !== null;
}

/** Delete the stored api_id / api_hash. */
export function clearConfig(): void {
  if (existsSync(CONFIG_PATH)) rmSync(CONFIG_PATH);
}

// ---- session ---------------------------------------------------------------

export function getSession(): string {
  const data = readJson<SessionData>(SESSION_PATH);
  return data?.session ?? "";
}

export function saveSession(session: string): void {
  writeSecure(SESSION_PATH, { session } satisfies SessionData);
}

export function hasSession(): boolean {
  return getSession().length > 0;
}

export function clearSession(): void {
  if (existsSync(SESSION_PATH)) rmSync(SESSION_PATH);
}

export const PATHS = {
  dir: CONFIG_DIR,
  config: CONFIG_PATH,
  session: SESSION_PATH,
} as const;
