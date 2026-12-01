import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { normalize } from "node:path";

export type ClientName = "codex" | "claude";
type ClientState = "ready" | "unregistered" | "different" | "missing" | "unavailable";

const entry = fileURLToPath(new URL("./index.js", import.meta.url));
const server = { command: process.execPath, args: [entry, "serve"] };
const name = (client: ClientName) => client === "codex" ? "Codex" : "Claude Code";
const windows = process.platform === "win32";

function cliArgs(client: ClientName): string[] {
  const options = client === "claude" ? ["--transport", "stdio", "--scope", "user"] : [];
  return ["mcp", "add", ...options, "telegram", "--", server.command, ...server.args];
}

function quote(shellArgument: string): string {
  if (/^[A-Za-z0-9_./:-]+$/.test(shellArgument)) return shellArgument;
  return windows ? "'" + shellArgument.replaceAll("'", "''") + "'" :
    "'" + shellArgument.replaceAll("'", "'\"'\"'") + "'";
}

export function clientCommand(client: ClientName): string {
  return [client, ...cliArgs(client)].map(quote).join(" ");
}

export function claudeConfigSnippet() {
  return { mcpServers: { telegram: server } };
}

const powershell = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$client = Get-Command -Name $env:TELEGRAM_MCP_CLIENT -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $client) { exit 127 }
$clientArguments = @(ConvertFrom-Json -InputObject $env:TELEGRAM_MCP_CLIENT_ARGS)
& $client.Source @clientArguments
exit $LASTEXITCODE
`;

function run(client: ClientName, args: string[]): Promise<{ ok: boolean; missing: boolean; output: string }> {
  const executable = windows ? "powershell.exe" : client;
  const argv = windows ? ["-NoProfile", "-NonInteractive", "-Command", powershell] : args;
  const env = windows ? { ...process.env, TELEGRAM_MCP_CLIENT: client, TELEGRAM_MCP_CLIENT_ARGS: JSON.stringify(args) } : process.env;
  return new Promise((resolve) => {
    execFile(executable, argv, { env, windowsHide: true, timeout: 12000, maxBuffer: 128 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, missing: error?.code === "ENOENT" || error?.code === 127, output: `${stdout}\n${stderr}`.trim() });
    });
  });
}

function samePath(left: string, right: string): boolean {
  const a = normalize(left);
  const b = normalize(right);
  return windows ? a.toLowerCase() === b.toLowerCase() : a === b;
}

async function state(client: ClientName): Promise<ClientState> {
  const result = await run(client, ["mcp", "get", "telegram", ...(client === "codex" ? ["--json"] : [])]);
  if (result.missing) return "missing";
  if (/no mcp server|not found|does not exist/i.test(result.output)) return "unregistered";
  if (!result.ok) return "unavailable";

  if (client === "claude") {
    return result.output.toLowerCase().includes(entry.toLowerCase()) && /\bserve\b/.test(result.output) ? "ready" : "different";
  }
  try {
    const config = JSON.parse(result.output);
    const { command, args } = config.transport ?? {};
    return config.enabled && Array.isArray(args) && args.length === 2 &&
      typeof args[0] === "string" && samePath(args[0], entry) && args[1] === "serve" &&
      typeof command === "string" && (command === "node" || samePath(command, server.command)) ? "ready" : "different";
  } catch {
    return "unavailable";
  }
}

export async function inspectClient(client: ClientName) {
  return { state: await state(client), command: clientCommand(client) };
}

export async function addClient(client: ClientName): Promise<{ ok: boolean; message: string }> {
  const current = await state(client);
  if (current === "ready") return { ok: true, message: `Telegram уже подключён к ${name(client)}.` };
  if (current === "missing") return { ok: false, message: `CLI ${name(client)} не найден. Команда для подключения доступна ниже.` };
  if (current === "different") return { ok: false, message: `В ${name(client)} уже есть сервер с именем telegram и другими настройками. Проверь его конфигурацию.` };
  if (current === "unavailable") return { ok: false, message: `Не удалось проверить настройки ${name(client)}. Используй команду ниже.` };

  const added = await run(client, cliArgs(client));
  if (!added.ok) return { ok: false, message: `Не удалось подключить Telegram к ${name(client)}. Используй команду ниже.` };
  return { ok: true, message: `Telegram подключён. Перезапусти ${name(client)}, чтобы загрузить инструменты.` };
}
