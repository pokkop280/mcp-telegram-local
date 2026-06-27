import { TelegramClient, Api, errors } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { Logger, LogLevel } from "telegram/extensions/Logger.js";
import bigInt, { type BigInteger } from "big-integer";
import { type AppConfig, getSession, hasSession, clearSession } from "./storage.js";

/** A gramjs logger fixed at NONE — also silences the version banner printed at
 *  client construction, which would otherwise leak onto stdout in MCP mode. */
export const silentLogger = (): Logger => new Logger(LogLevel.NONE);

/**
 * Thin, typed wrapper around the gramjs MTProto client.
 *
 * Responsibilities:
 *   - own the TelegramClient lifecycle (connect / authorize check),
 *   - resolve user-supplied chat ids / usernames into gramjs entities,
 *   - run RPC calls through a FloodWait-aware retry helper,
 *   - convert raw gramjs objects into plain, documented JSON.
 */

export type EntityLike = string | number | BigInteger;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class TelegramManager {
  readonly client: TelegramClient;

  constructor(session: string, config: AppConfig) {
    this.client = new TelegramClient(
      new StringSession(session),
      config.apiId,
      config.apiHash,
      {
        connectionRetries: 5,
        // gramjs auto-sleeps for flood waits up to this many seconds; longer
        // ones are thrown and handled by withFloodRetry below.
        floodSleepThreshold: 60,
        autoReconnect: true,
        retryDelay: 1000,
        // Silences all gramjs logging (incl. the version banner) so it can't
        // corrupt the MCP JSON-RPC stream on stdout.
        baseLogger: silentLogger(),
      }
    );
  }

  async connect(): Promise<void> {
    if (!this.client.connected) {
      await this.client.connect();
    }
  }

  async isAuthorized(): Promise<boolean> {
    try {
      return await this.client.checkAuthorization();
    } catch {
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.disconnect();
    } catch {
      /* ignore */
    }
  }

  /** Convert a user-supplied chat id / @username / phone into a gramjs entity ref. */
  toEntity(chatId: string | number): EntityLike {
    if (typeof chatId === "number") return chatId;
    const s = String(chatId).trim();
    if (s.startsWith("@") || s.startsWith("https://") || s.startsWith("t.me")) {
      return s;
    }
    if (/^-?\d+$/.test(s)) return bigInt(s);
    return s; // bare username or phone number
  }

  /** Resolve to a full entity (User / Chat / Channel), FloodWait-safe. */
  async getEntity(chatId: string | number) {
    return withFloodRetry(() => this.client.getEntity(this.toEntity(chatId)));
  }
}

/**
 * Revoke the session on Telegram's side (best effort) and delete it locally.
 * Used by both the CLI `logout` command and the web UI.
 */
export async function logoutAndClear(config: AppConfig | null): Promise<void> {
  if (config && hasSession()) {
    try {
      const mgr = new TelegramManager(getSession(), config);
      await mgr.connect();
      await mgr.client.invoke(new Api.auth.LogOut());
      await mgr.disconnect();
    } catch {
      // Network/auth errors shouldn't block clearing the local session.
    }
  }
  clearSession();
}

/**
 * Retry an RPC call when Telegram asks us to wait (FLOOD_WAIT). gramjs handles
 * short waits internally (floodSleepThreshold); this covers the rest, up to a
 * sane cap so a tool call can't hang forever.
 */
export async function withFloodRetry<T>(
  fn: () => Promise<T>,
  maxWaitSeconds = 300
): Promise<T> {
  for (;;) {
    try {
      return await fn();
    } catch (err: unknown) {
      const e = err as { seconds?: number; errorMessage?: string };
      const isFlood =
        err instanceof errors.FloodWaitError ||
        e?.errorMessage === "FLOOD_WAIT";
      if (isFlood && typeof e.seconds === "number" && e.seconds <= maxWaitSeconds) {
        await sleep((e.seconds + 1) * 1000);
        continue;
      }
      throw err;
    }
  }
}

// ---------------------------------------------------------------------------
// Serializers: raw gramjs objects -> plain JSON with documented fields.
// ---------------------------------------------------------------------------

const idStr = (id: unknown): string | null =>
  id === undefined || id === null ? null : String(id);

const toIso = (unix: number | undefined | null): string | null =>
  unix ? new Date(unix * 1000).toISOString() : null;

export interface MediaInfo {
  type: string;
  file_name: string | null;
  mime_type: string | null;
  size: number | null;
}

export function describeMedia(msg: Api.Message): MediaInfo | null {
  const media = msg.media as unknown as { className?: string } | undefined;
  if (!media) return null;
  const cls = media.className;
  const info: MediaInfo = { type: "unknown", file_name: null, mime_type: null, size: null };

  if (cls === "MessageMediaPhoto") {
    info.type = "photo";
  } else if (cls === "MessageMediaDocument") {
    const doc = (media as unknown as { document?: any }).document;
    info.mime_type = doc?.mimeType ?? null;
    info.size = doc?.size != null ? Number(doc.size) : null;
    const nameAttr = doc?.attributes?.find(
      (a: { className: string }) => a.className === "DocumentAttributeFilename"
    );
    info.file_name = nameAttr?.fileName ?? null;
    if (info.mime_type?.startsWith("video")) info.type = "video";
    else if (info.mime_type?.startsWith("audio")) info.type = "audio";
    else if (info.mime_type?.startsWith("image")) info.type = "image";
    else info.type = "document";
  } else if (cls === "MessageMediaWebPage") {
    info.type = "webpage";
  } else if (cls === "MessageMediaGeo" || cls === "MessageMediaGeoLive") {
    info.type = "geo";
  } else if (cls === "MessageMediaContact") {
    info.type = "contact";
  } else if (cls) {
    info.type = cls;
  }
  return info;
}

export interface SerializedMessage {
  id: number;
  chat_id: string | null;
  date: string | null;
  text: string;
  out: boolean;
  sender_id: string | null;
  reply_to_message_id: number | null;
  media: MediaInfo | null;
  edited: boolean;
  views: number | null;
}

export function serializeMessage(msg: Api.Message): SerializedMessage {
  return {
    id: msg.id,
    chat_id: idStr(msg.chatId),
    date: toIso(msg.date),
    text: msg.message ?? "",
    out: Boolean(msg.out),
    sender_id: idStr(msg.senderId),
    reply_to_message_id: msg.replyToMsgId ?? null,
    media: describeMedia(msg),
    edited: Boolean(msg.editDate),
    views: msg.views ?? null,
  };
}

function entityType(entity: any): string {
  if (!entity) return "unknown";
  switch (entity.className) {
    case "User":
      return entity.bot ? "bot" : "user";
    case "Chat":
    case "ChatForbidden":
      return "group";
    case "Channel":
    case "ChannelForbidden":
      return entity.megagroup ? "supergroup" : "channel";
    default:
      return "unknown";
  }
}

export interface SerializedDialog {
  id: string;
  title: string;
  type: string;
  username: string | null;
  unread_count: number;
  is_pinned: boolean;
  is_archived: boolean;
  last_message: { id: number; text: string; date: string | null; out: boolean } | null;
}

export function serializeDialog(dialog: any): SerializedDialog {
  const entity = dialog.entity;
  const msg = dialog.message;
  return {
    id: idStr(dialog.id) ?? "",
    title: dialog.title ?? entity?.username ?? "",
    type: entityType(entity),
    username: entity?.username ?? null,
    unread_count: dialog.unreadCount ?? 0,
    is_pinned: Boolean(dialog.pinned),
    is_archived: Boolean(dialog.archived),
    last_message: msg
      ? {
          id: msg.id,
          text: msg.message ?? "",
          date: toIso(msg.date),
          out: Boolean(msg.out),
        }
      : null,
  };
}

export interface SerializedUser {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  is_bot: boolean;
  is_contact: boolean;
}

export function serializeUser(u: any): SerializedUser {
  return {
    id: idStr(u?.id) ?? "",
    username: u?.username ?? null,
    first_name: u?.firstName ?? null,
    last_name: u?.lastName ?? null,
    phone: u?.phone ?? null,
    is_bot: Boolean(u?.bot),
    is_contact: Boolean(u?.contact),
  };
}
