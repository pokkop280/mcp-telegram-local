import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Api } from "telegram";
import bigInt from "big-integer";
import { existsSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { z } from "zod";
import { CONFIG_DIR } from "./storage.js";
import {
  type TelegramManager,
  withFloodRetry,
  serializeMessage,
  serializeDialog,
  serializeUser,
} from "./client.js";

const DOWNLOAD_DIR = join(CONFIG_DIR, "downloads");

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function fail(message: string): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: message }, null, 2) }],
    isError: true,
  };
}

/** Register a tool with uniform error handling (incl. expired-session hints). */
function defineTool<S extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  description: string,
  shape: S,
  handler: (args: z.infer<z.ZodObject<S>>) => Promise<ToolResult>
): void {
  const wrapped = async (args: unknown): Promise<ToolResult> => {
    try {
      return await handler(args as z.infer<z.ZodObject<S>>);
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err);
      if (/AUTH_KEY|SESSION_REVOKED|SESSION_EXPIRED|UNAUTHORIZED|not authorized/i.test(msg)) {
        return fail(
          `Telegram session is invalid or expired. Re-authorize by running:  npx mcp-telegram auth\n(${msg})`
        );
      }
      return fail(msg);
    }
  };
  // The SDK's overloads don't play nicely with our generic wrapper; the runtime
  // signature (name, description, shape, cb) is correct, so register directly.
  (server.tool as (...a: unknown[]) => unknown)(name, description, shape, wrapped);
}

export function registerTools(server: McpServer, mgr: TelegramManager): void {
  // ---- Reading -----------------------------------------------------------

  defineTool(
    server,
    "get_dialogs",
    "List the user's Telegram chats/dialogs (private chats, groups, channels), most-recent first. Returns id, title, type, unread count and a preview of the last message.",
    {
      limit: z.number().int().min(1).max(200).default(30).describe("How many dialogs to return"),
      offset: z.number().int().min(0).default(0).describe("How many dialogs to skip from the top"),
    },
    async ({ limit, offset }) => {
      const all = await withFloodRetry(() =>
        mgr.client.getDialogs({ limit: limit + offset })
      );
      const slice = all.slice(offset, offset + limit);
      return ok({ count: slice.length, dialogs: slice.map(serializeDialog) });
    }
  );

  defineTool(
    server,
    "get_messages",
    "Fetch recent message history from a chat. chat_id may be a numeric id, @username, or t.me link. Returns newest messages first.",
    {
      chat_id: z.string().describe("Numeric chat id, @username, or t.me link"),
      limit: z.number().int().min(1).max(200).default(30),
    },
    async ({ chat_id, limit }) => {
      const entity = await mgr.getEntity(chat_id);
      const messages = await withFloodRetry(() =>
        mgr.client.getMessages(entity, { limit })
      );
      return ok({
        chat_id,
        count: messages.length,
        messages: messages.map(serializeMessage),
      });
    }
  );

  defineTool(
    server,
    "search_messages",
    "Search messages by text. With chat_id, searches inside that one chat; without it, searches globally across all chats.",
    {
      query: z.string().min(1).describe("Text to search for"),
      chat_id: z.string().optional().describe("Restrict search to this chat (id/@username)"),
      limit: z.number().int().min(1).max(100).default(30),
    },
    async ({ query, chat_id, limit }) => {
      if (chat_id) {
        const entity = await mgr.getEntity(chat_id);
        const messages = await withFloodRetry(() =>
          mgr.client.getMessages(entity, { search: query, limit })
        );
        return ok({
          query,
          chat_id,
          count: messages.length,
          messages: messages.map(serializeMessage),
        });
      }
      const res: any = await withFloodRetry(() =>
        mgr.client.invoke(
          new Api.messages.SearchGlobal({
            q: query,
            filter: new Api.InputMessagesFilterEmpty(),
            minDate: 0,
            maxDate: 0,
            offsetRate: 0,
            offsetPeer: new Api.InputPeerEmpty(),
            offsetId: 0,
            limit,
          })
        )
      );
      const messages = (res.messages ?? []).filter(
        (m: any) => m.className === "Message"
      );
      return ok({
        query,
        scope: "global",
        count: messages.length,
        messages: messages.map((m: Api.Message) => serializeMessage(m)),
      });
    }
  );

  defineTool(
    server,
    "get_unread",
    "List every chat that has unread messages, together with those unread messages. Useful for triaging an inbox.",
    {
      max_chats: z.number().int().min(1).max(100).default(30),
      max_messages_per_chat: z.number().int().min(1).max(100).default(20),
    },
    async ({ max_chats, max_messages_per_chat }) => {
      const dialogs = await withFloodRetry(() =>
        mgr.client.getDialogs({ limit: 100 })
      );
      const unread = dialogs
        .filter((d: any) => (d.unreadCount ?? 0) > 0)
        .slice(0, max_chats);

      const items = [];
      for (const d of unread) {
        const take = Math.min(d.unreadCount ?? 0, max_messages_per_chat);
        const messages = await withFloodRetry(() =>
          mgr.client.getMessages(d.entity, { limit: take })
        );
        items.push({
          chat: serializeDialog(d),
          messages: messages.map(serializeMessage),
        });
      }
      return ok({ chats_with_unread: items.length, items });
    }
  );

  // ---- Actions -----------------------------------------------------------

  defineTool(
    server,
    "send_message",
    "Send a text message to a chat.",
    {
      chat_id: z.string().describe("Numeric chat id, @username, or t.me link"),
      text: z.string().min(1).describe("Message text (Markdown supported)"),
    },
    async ({ chat_id, text }) => {
      const entity = await mgr.getEntity(chat_id);
      const sent = await withFloodRetry(() =>
        mgr.client.sendMessage(entity, { message: text })
      );
      return ok({
        sent: true,
        chat_id,
        message_id: sent.id,
        date: sent.date ? new Date(sent.date * 1000).toISOString() : null,
      });
    }
  );

  defineTool(
    server,
    "reply_to_message",
    "Reply to a specific message in a chat (creates a threaded reply).",
    {
      chat_id: z.string(),
      message_id: z.number().int().describe("Id of the message being replied to"),
      text: z.string().min(1),
    },
    async ({ chat_id, message_id, text }) => {
      const entity = await mgr.getEntity(chat_id);
      const sent = await withFloodRetry(() =>
        mgr.client.sendMessage(entity, { message: text, replyTo: message_id })
      );
      return ok({ sent: true, chat_id, reply_to: message_id, message_id: sent.id });
    }
  );

  defineTool(
    server,
    "forward_message",
    "Forward a message from one chat to another.",
    {
      from_chat: z.string().describe("Source chat id/@username"),
      to_chat: z.string().describe("Destination chat id/@username"),
      message_id: z.number().int(),
    },
    async ({ from_chat, to_chat, message_id }) => {
      const fromPeer = await mgr.getEntity(from_chat);
      const toPeer = await mgr.getEntity(to_chat);
      const res: any = await withFloodRetry(() =>
        mgr.client.forwardMessages(toPeer, {
          messages: [message_id],
          fromPeer,
        })
      );
      const forwarded = Array.isArray(res) ? res : [res];
      return ok({
        forwarded: true,
        from_chat,
        to_chat,
        source_message_id: message_id,
        new_message_ids: forwarded.map((m: any) => m?.id).filter(Boolean),
      });
    }
  );

  // ---- Media & files -----------------------------------------------------

  defineTool(
    server,
    "download_file",
    "Download the media (photo/document/video/audio) attached to a message. Saves it under ~/.mcp-telegram/downloads and returns the local path. Set include_base64 for small files to also get the bytes inline.",
    {
      chat_id: z.string(),
      message_id: z.number().int(),
      include_base64: z
        .boolean()
        .default(false)
        .describe("Also return base64 (only honored for files < 5 MB)"),
    },
    async ({ chat_id, message_id, include_base64 }) => {
      const entity = await mgr.getEntity(chat_id);
      const messages = await withFloodRetry(() =>
        mgr.client.getMessages(entity, { ids: message_id })
      );
      const msg = messages[0];
      if (!msg) return fail(`Message ${message_id} not found in ${chat_id}`);
      if (!msg.media) return fail("That message has no downloadable media.");

      if (!existsSync(DOWNLOAD_DIR)) mkdirSync(DOWNLOAD_DIR, { recursive: true });

      const buffer = (await withFloodRetry(() =>
        mgr.client.downloadMedia(msg, {})
      )) as Buffer | undefined;
      if (!buffer || !buffer.length) return fail("Download returned no data.");

      const media = serializeMessage(msg).media;
      const name =
        media?.file_name ??
        `${chat_id.replace(/[^\w.-]/g, "_")}_${message_id}.${extFor(media?.mime_type)}`;
      const outPath = join(DOWNLOAD_DIR, basename(name));
      const { writeFileSync } = await import("node:fs");
      writeFileSync(outPath, buffer);

      const result: Record<string, unknown> = {
        downloaded: true,
        path: outPath,
        size: buffer.length,
        media,
      };
      if (include_base64 && buffer.length < 5 * 1024 * 1024) {
        result.base64 = buffer.toString("base64");
      }
      return ok(result);
    }
  );

  defineTool(
    server,
    "send_file",
    "Send a local file (document, photo, etc.) to a chat, with an optional caption.",
    {
      chat_id: z.string(),
      file_path: z.string().describe("Absolute path to a local file"),
      caption: z.string().optional(),
    },
    async ({ chat_id, file_path, caption }) => {
      if (!existsSync(file_path)) return fail(`File not found: ${file_path}`);
      const entity = await mgr.getEntity(chat_id);
      const sent: any = await withFloodRetry(() =>
        mgr.client.sendFile(entity, { file: file_path, caption })
      );
      return ok({ sent: true, chat_id, message_id: sent?.id ?? null, file: file_path });
    }
  );

  // ---- Contacts & groups -------------------------------------------------

  defineTool(
    server,
    "get_contacts",
    "List the user's saved Telegram contacts.",
    {},
    async () => {
      const res: any = await withFloodRetry(() =>
        mgr.client.invoke(new Api.contacts.GetContacts({ hash: bigInt(0) }))
      );
      const users = res.users ?? [];
      return ok({ count: users.length, contacts: users.map(serializeUser) });
    }
  );

  defineTool(
    server,
    "get_chat_members",
    "List members/participants of a group or channel.",
    {
      chat_id: z.string(),
      limit: z.number().int().min(1).max(500).default(100),
    },
    async ({ chat_id, limit }) => {
      const entity = await mgr.getEntity(chat_id);
      const participants = await withFloodRetry(() =>
        mgr.client.getParticipants(entity, { limit })
      );
      return ok({
        chat_id,
        count: participants.length,
        members: participants.map(serializeUser),
      });
    }
  );
}

function extFor(mime: string | null | undefined): string {
  if (!mime) return "bin";
  if (mime.includes("jpeg")) return "jpg";
  const slash = mime.split("/")[1];
  return slash ? slash.split(";")[0] : "bin";
}
