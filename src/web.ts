import http from "node:http";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import QRCode from "qrcode";
import {
  getConfig,
  saveConfig,
  clearConfig,
  getSession,
  hasSession,
  type AppConfig,
} from "./storage.js";
import {
  TelegramManager,
  serializeUser,
  logoutAndClear,
  silentLogger,
  type SerializedUser,
} from "./client.js";
import { addClient, claudeConfigSnippet, inspectClient } from "./clients.js";
import { printMtprotoNote } from "./notice.js";
import { PAGE_HTML } from "./web-page.js";

/**
 * Local control-panel web server.
 *
 * Bridges gramjs's callback-based login (phone code / 2FA / QR) to a stateless
 * HTTP/JSON API the browser polls. Bound to 127.0.0.1 only — never exposed to
 * the network. A fresh LoginController is created per attempt so that a
 * cancelled/retried login can never clobber the state of a newer one.
 */

type Step = "idle" | "sending" | "qr" | "code" | "password" | "done" | "error";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (v: T) => void;
}
function defer<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function friendly(msg: string): string {
  if (/PHONE_CODE_INVALID/i.test(msg)) return "Invalid code.";
  if (/PHONE_CODE_EXPIRED/i.test(msg)) return "The code expired — start again.";
  if (/PASSWORD_HASH_INVALID/i.test(msg)) return "Wrong password.";
  if (/PHONE_NUMBER_INVALID/i.test(msg)) return "Invalid phone number.";
  if (/PHONE_NUMBER_BANNED/i.test(msg)) return "This phone number is banned by Telegram.";
  if (/API_ID_INVALID/i.test(msg)) return "api_id / api_hash are invalid — re-enter them.";
  if (/AUTH_USER_CANCEL/i.test(msg)) return "Login was cancelled.";
  const flood = msg.match(/FLOOD_WAIT_(\d+)/i);
  if (flood) return `Too many attempts. Wait ${flood[1]}s and try again.`;
  return msg;
}

interface LoginState {
  step: Step;
  error?: string;
  qrUrl?: string;
  qrSvg?: string;
  user?: SerializedUser;
}

class LoginController {
  private step: Step = "idle";
  private error?: string;
  private qrUrl?: string;
  private qrSvg?: string;
  private user?: SerializedUser;

  private readonly bus = new EventEmitter();
  private client?: TelegramClient;
  private codeD?: Deferred<string>;
  private pwD?: Deferred<string>;
  private codeAttempt = 0;
  private pwAttempt = 0;

  constructor(private readonly config: AppConfig) {
    this.bus.setMaxListeners(0);
  }

  state(): LoginState {
    return { step: this.step, error: this.error, qrUrl: this.qrUrl, qrSvg: this.qrSvg, user: this.user };
  }

  async dispose(): Promise<void> {
    this.codeD?.resolve("");
    this.pwD?.resolve("");
    try {
      await this.client?.disconnect();
    } catch {
      /* ignore */
    }
  }

  private set(step: Step, error?: string): void {
    this.step = step;
    this.error = error;
    this.bus.emit("change");
  }

  private wait(pred: () => boolean, ms = 120000): Promise<void> {
    return new Promise((resolve, reject) => {
      if (pred()) return resolve();
      const cleanup = () => {
        clearTimeout(timer);
        this.bus.off("change", onChange);
      };
      const onChange = () => {
        if (pred()) {
          cleanup();
          resolve();
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out — please try again."));
      }, ms);
      this.bus.on("change", onChange);
    });
  }

  private async ensureClient(): Promise<void> {
    if (this.client) return;
    this.client = new TelegramClient(
      new StringSession(getSession()),
      this.config.apiId,
      this.config.apiHash,
      { connectionRetries: 5, baseLogger: silentLogger() }
    );
    await this.client.connect();
  }

  private async finishOk(): Promise<void> {
    const { saveSession } = await import("./storage.js");
    saveSession(this.client!.session.save() as unknown as string);
    this.user = serializeUser(await this.client!.getMe());
    this.set("done");
  }

  async startQr(): Promise<void> {
    await this.ensureClient();
    this.set("sending");
    void (async () => {
      try {
        await this.client!.signInUserWithQrCode(
          { apiId: this.config.apiId, apiHash: this.config.apiHash },
          {
            qrCode: async (code) => {
              const url = "tg://login?token=" + (code.token as Buffer).toString("base64url");
              this.qrUrl = url;
              this.qrSvg = await QRCode.toString(url, { type: "svg", margin: 1 });
              this.set("qr");
            },
            password: async () => {
              this.pwD = defer();
              this.pwAttempt += 1;
              this.set("password");
              return this.pwD.promise;
            },
            onError: async (err: Error) => {
              const msg = err.message ?? String(err);
              if (/PASSWORD_HASH_INVALID/i.test(msg)) return false; // retry password
              this.set("error", friendly(msg));
              return true;
            },
          }
        );
        await this.finishOk();
      } catch (err) {
        if (this.step !== "done") this.set("error", friendly((err as Error).message ?? String(err)));
      }
    })();
    await this.wait(() => this.step === "qr" || this.step === "error" || this.step === "done");
  }

  async startPhone(phone: string): Promise<void> {
    await this.ensureClient();
    void (async () => {
      try {
        await this.client!.start({
          phoneNumber: async () => phone,
          phoneCode: async () => {
            this.codeD = defer();
            this.codeAttempt += 1;
            this.set("code");
            return this.codeD.promise;
          },
          password: async () => {
            this.pwD = defer();
            this.pwAttempt += 1;
            this.set("password");
            return this.pwD.promise;
          },
          onError: async (err: Error) => {
            const msg = err.message ?? String(err);
            if (/PHONE_NUMBER_INVALID|PHONE_NUMBER_BANNED|API_ID_INVALID/i.test(msg)) {
              this.set("error", friendly(msg));
              return true; // unrecoverable — stop
            }
            return false; // let gramjs retry the code / password
          },
        });
        await this.finishOk();
      } catch (err) {
        if (this.step !== "done") this.set("error", friendly((err as Error).message ?? String(err)));
      }
    })();
    await this.wait(() => this.step !== "sending" && this.step !== "idle");
  }

  async submitCode(code: string): Promise<LoginState> {
    if (!this.codeD) throw new Error("Not awaiting a code.");
    const before = this.codeAttempt;
    this.codeD.resolve(code);
    await this.wait(
      () =>
        this.step === "done" ||
        this.step === "error" ||
        this.step === "password" ||
        (this.step === "code" && this.codeAttempt > before)
    );
    if (this.step === "code" && this.codeAttempt > before) this.error = "Invalid code — try again.";
    return this.state();
  }

  async submitPassword(pw: string): Promise<LoginState> {
    if (!this.pwD) throw new Error("Not awaiting a password.");
    const before = this.pwAttempt;
    this.pwD.resolve(pw);
    await this.wait(
      () =>
        this.step === "done" ||
        this.step === "error" ||
        (this.step === "password" && this.pwAttempt > before)
    );
    if (this.step === "password" && this.pwAttempt > before)
      this.error = "Wrong password — try again.";
    return this.state();
  }
}

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

function sendJson(res: http.ServerResponse, obj: unknown, code = 200): void {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 4096) throw new Error("Слишком большой запрос.");
  }
  return data ? JSON.parse(data) : {};
}

async function statusPayload() {
  const cfg = getConfig();
  if (!cfg) return { hasConfig: false, authorized: false, me: null };
  if (!hasSession()) return { hasConfig: true, authorized: false, me: null };
  try {
    const mgr = new TelegramManager(getSession(), cfg);
    await mgr.connect();
    const authorized = await mgr.isAuthorized();
    const me = authorized ? serializeUser(await mgr.client.getMe()) : null;
    await mgr.disconnect();
    return { hasConfig: true, authorized, me };
  } catch {
    return { hasConfig: true, authorized: false, me: null };
  }
}

function openBrowser(url: string): void {
  try {
    if (process.platform === "win32") {
      const opener = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore", windowsHide: true });
      opener.on("error", () => {});
      opener.unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    /* user can open the URL manually */
  }
}

function listen(server: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (e: NodeJS.ErrnoException) => {
      if (e.code === "EADDRINUSE") {
        server.removeListener("error", onError);
        server.listen(0, "127.0.0.1", () => resolve((server.address() as { port: number }).port));
      } else {
        reject(e);
      }
    };
    server.once("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", onError);
      resolve((server.address() as { port: number }).port);
    });
  });
}

/** Start the control panel. Resolves once it's listening; keeps running after. */
export async function startWebUi(opts: { port?: number; open?: boolean } = {}): Promise<void> {
  let login: LoginController | null = null;

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host;
      const port = req.socket.localPort;
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return sendJson(res, { error: "Недопустимый адрес." }, 403);
      const origin = `http://${host}`;
      const path = new URL(req.url ?? "/", origin).pathname;
      const m = req.method ?? "GET";
      if (m === "POST" && (req.headers.origin !== origin || !req.headers["content-type"]?.startsWith("application/json"))) {
        return sendJson(res, { error: "Открой локальную панель Telegram." }, 403);
      }

      if (m === "GET" && path === "/") {
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
          "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        });
        return res.end(PAGE_HTML);
      }
      if (m === "GET" && path === "/api/status") return sendJson(res, await statusPayload());

      if (m === "POST" && path === "/api/config") {
        const b = await readBody(req);
        const apiId = Number(b.apiId);
        const apiHash = String(b.apiHash ?? "").trim();
        if (!Number.isInteger(apiId) || apiId <= 0) return sendJson(res, { error: "api_id must be a number" });
        if (apiHash.length < 8) return sendJson(res, { error: "api_hash looks too short" });
        saveConfig({ apiId, apiHash });
        return sendJson(res, { ok: true });
      }

      if (m === "POST" && path === "/api/login/cancel") {
        const old = login;
        login = null;
        void old?.dispose();
        return sendJson(res, { ok: true });
      }
      if (m === "POST" && path === "/api/login/qr") {
        const cfg = getConfig();
        if (!cfg) return sendJson(res, { step: "error", error: "Set API credentials first." });
        void login?.dispose();
        const current = login = new LoginController(cfg);
        await current.startQr();
        return sendJson(res, current.state());
      }
      if (m === "POST" && path === "/api/login/phone") {
        const cfg = getConfig();
        if (!cfg) return sendJson(res, { step: "error", error: "Set API credentials first." });
        const b = await readBody(req);
        void login?.dispose();
        const current = login = new LoginController(cfg);
        await current.startPhone(String(b.phone ?? "").trim());
        return sendJson(res, current.state());
      }
      if (m === "POST" && path === "/api/login/code") {
        if (!login) return sendJson(res, { step: "error", error: "Session expired — start again." });
        const b = await readBody(req);
        return sendJson(res, await login.submitCode(String(b.code ?? "").trim()));
      }
      if (m === "POST" && path === "/api/login/password") {
        if (!login) return sendJson(res, { step: "error", error: "Session expired — start again." });
        const b = await readBody(req);
        return sendJson(res, await login.submitPassword(String(b.password ?? "")));
      }
      if (m === "GET" && path === "/api/login/state") {
        return sendJson(res, login ? login.state() : { step: "idle" });
      }

      if (m === "GET" && path === "/api/claude/snippet") {
        return sendJson(res, { snippet: JSON.stringify(claudeConfigSnippet(), null, 2) });
      }
      const client = path === "/api/clients/codex" ? "codex" :
        path === "/api/clients/claude" || path === "/api/claude" ? "claude" : null;
      if (client && m === "GET") return sendJson(res, await inspectClient(client));
      if (client && m === "POST") return sendJson(res, await addClient(client));

      if (m === "POST" && path === "/api/logout") {
        await logoutAndClear(getConfig());
        const old = login;
        login = null;
        void old?.dispose();
        return sendJson(res, { ok: true });
      }
      if (m === "POST" && path === "/api/config/delete") {
        // Deleting the keys makes the session unusable, so reset everything:
        // revoke the session on Telegram, then remove session + credentials.
        await logoutAndClear(getConfig());
        clearConfig();
        const old = login;
        login = null;
        void old?.dispose();
        return sendJson(res, { ok: true });
      }

      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
    } catch (err) {
      sendJson(res, { error: (err as Error).message ?? String(err) }, 500);
    }
  });

  const port = await listen(server, opts.port ?? 8765);
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n  mcp-telegram control panel → ${url}`);
  console.log("  (local only · press Ctrl+C to stop)\n");
  printMtprotoNote();
  console.log();
  if (opts.open !== false) openBrowser(url);
}
