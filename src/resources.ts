import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  type TelegramManager,
  withFloodRetry,
  serializeMessage,
  serializeDialog,
  serializeUser,
} from "./client.js";

/**
 * MCP resources — read-only data Claude can pull into context by URI:
 *   telegram://dialogs        all dialogs
 *   telegram://chat/{id}      one chat + its recent messages
 *   telegram://unread         chats with unread messages
 *   telegram://me             the current user's profile
 */
export function registerResources(server: McpServer, mgr: TelegramManager): void {
  const json = (uri: string, data: unknown) => ({
    contents: [
      { uri, mimeType: "application/json", text: JSON.stringify(data, null, 2) },
    ],
  });

  server.resource(
    "dialogs",
    "telegram://dialogs",
    { description: "All Telegram dialogs (chats, groups, channels)", mimeType: "application/json" },
    async (uri) => {
      const dialogs = await withFloodRetry(() => mgr.client.getDialogs({ limit: 100 }));
      return json(uri.href, {
        count: dialogs.length,
        dialogs: dialogs.map(serializeDialog),
      });
    }
  );

  server.resource(
    "unread",
    "telegram://unread",
    { description: "Chats that currently have unread messages", mimeType: "application/json" },
    async (uri) => {
      const dialogs = await withFloodRetry(() => mgr.client.getDialogs({ limit: 100 }));
      const unread = dialogs.filter((d: any) => (d.unreadCount ?? 0) > 0);
      const items = [];
      for (const d of unread) {
        const messages = await withFloodRetry(() =>
          mgr.client.getMessages(d.entity, { limit: Math.min(d.unreadCount ?? 0, 20) })
        );
        items.push({ chat: serializeDialog(d), messages: messages.map(serializeMessage) });
      }
      return json(uri.href, { chats_with_unread: items.length, items });
    }
  );

  server.resource(
    "me",
    "telegram://me",
    { description: "Profile of the currently logged-in user", mimeType: "application/json" },
    async (uri) => {
      const me = await withFloodRetry(() => mgr.client.getMe());
      return json(uri.href, serializeUser(me));
    }
  );

  server.resource(
    "chat",
    new ResourceTemplate("telegram://chat/{id}", { list: undefined }),
    { description: "A single chat with its recent messages", mimeType: "application/json" },
    async (uri, variables) => {
      const id = Array.isArray(variables.id) ? variables.id[0] : variables.id;
      const entity: any = await mgr.getEntity(String(id));
      const messages = await withFloodRetry(() =>
        mgr.client.getMessages(entity, { limit: 50 })
      );
      return json(uri.href, {
        chat: {
          id: String(entity.id),
          title: entity.title ?? entity.firstName ?? entity.username ?? null,
          username: entity.username ?? null,
          type: entity.className,
        },
        count: messages.length,
        messages: messages.map(serializeMessage),
      });
    }
  );
}
