# mcp-telegram-local

A **local MCP (Model Context Protocol) server** for using your personal Telegram account in **Codex** and **Claude Code** over MTProto.

The server provides 11 tools and 4 resources for reading messages, searching chats, sending replies, and forwarding files from your Telegram account.

```bash
npm ci
npm run build
node dist/index.js ui
```

---

## What makes this different

The server signs in to your Telegram account with [GramJS](https://github.com/gram-js/gramjs) and can access chats, groups, channels, contacts, and message history available to that account.

---

## Privacy & security

- **MTProto encryption.** All traffic between your computer and Telegram's servers is encrypted using MTProto — Telegram's own protocol. From Telegram's perspective, this is just another device you're logged into.
- **Local credentials.** Your `api_id`, `api_hash`, and session file are stored in `~/.mcp-telegram/`. The selected AI client receives the results of the MCP tools it calls.
- **Local process.** Codex and Claude Code start `node dist/index.js serve` on your computer and communicate with the server over stdio.
- **Session access.** Keep `~/.mcp-telegram/session.json` private. To sign out and remove the saved session, use Account settings in the panel or run `node dist/index.js logout`.

---

## Requirements

- **Node.js 18 or later**
- **Telegram account**
- **`api_id` and `api_hash`** from [my.telegram.org](https://my.telegram.org) — free, takes 2 minutes (see below)

---

## Quick start

### Option A — Web panel (recommended)

```bash
node dist/index.js ui
```

This opens a local web page at `http://127.0.0.1:8765` (only accessible from your computer). From there you can:

1. Enter your `api_id` and `api_hash`
2. Log in via **QR code** (scan with your phone) or **phone number** (code sent via SMS or Telegram)
3. Enter your **2FA password** if Telegram asks for it.
4. Choose **Codex** or **Claude Code**. Register the server from its card or copy the terminal command under that card.

Restart the client you configured. Check for `telegram` in the Codex MCP server list or in Claude Code's `/mcp` menu.

### Option B — Terminal login

```bash
node dist/index.js auth
```

Walks you through login interactively in the terminal (phone number or QR code printed as ASCII art), then automatically registers the server in Claude Code.

---

## Getting api_id and api_hash

You need these once. They identify your app to Telegram and are stored locally.

1. Open **https://my.telegram.org** and log in with your phone number
2. Click **"API development tools"**
3. Fill in any app name and short name (e.g. `MyApp` / `myapp`) — the values don't matter
4. Copy the **`api_id`** (a number) and **`api_hash`** (a long hex string)

Paste them into the web panel or terminal when prompted. They're saved to `~/.mcp-telegram/config.json` and never needed again.

---

## All commands

```bash
node dist/index.js ui              # Open the setup panel
node dist/index.js auth            # Log in via terminal and register in Claude Code
node dist/index.js status          # Check the session
node dist/index.js add_mcp codex   # Register in Codex
node dist/index.js add_mcp claude  # Register in Claude Code
node dist/index.js logout          # Sign out and remove the saved session
node dist/index.js delete_key      # Sign out and remove the API keys
node dist/index.js config          # Print configuration and client commands
node dist/index.js serve           # Start the MCP server over stdio
node dist/index.js help            # Show help
```

---

## How the clients use this server

Once registered, the client launches `node dist/index.js serve` when it needs Telegram. The local web panel is a separate process for setup.

The config Claude Code stores looks like this:

```json
{
  "mcpServers": {
    "telegram": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/mcp-telegram-local/dist/index.js", "serve"]
    }
  }
}
```

Run `node dist/index.js config` to generate commands and configuration with the paths on your machine.

---

## MCP tools

| Tool | Parameters | What it does |
|---|---|---|
| `get_dialogs` | `limit`, `offset` | List your chats and channels |
| `get_messages` | `chat_id`, `limit` | Fetch message history from a chat |
| `search_messages` | `query`, `chat_id?`, `limit` | Search messages globally or in a specific chat |
| `get_unread` | `max_chats`, `max_messages_per_chat` | Fetch all unread messages across chats |
| `send_message` | `chat_id`, `text` | Send a text message |
| `reply_to_message` | `chat_id`, `message_id`, `text` | Reply to a specific message |
| `forward_message` | `from_chat`, `to_chat`, `message_id` | Forward a message between chats |
| `download_file` | `chat_id`, `message_id`, `include_base64?` | Download a file or photo from a message |
| `send_file` | `chat_id`, `file_path`, `caption?` | Send a file from your computer |
| `get_contacts` | — | List your Telegram contacts |
| `get_chat_members` | `chat_id`, `limit` | List members of a group or channel |

> `chat_id` accepts a numeric ID, `@username`, or a `t.me/...` link.

## MCP resources

| URI | Description |
|---|---|
| `telegram://dialogs` | All your dialogs/chats |
| `telegram://chat/{id}` | A specific chat with recent messages |
| `telegram://unread` | All unread messages |
| `telegram://me` | Your Telegram profile |

---

## Example requests

Once connected, just describe what you want in plain English:

- *"Summarize the last 50 messages from my chat with Alex"*
- *"Reply to Maria that I'll be there at 7pm"*
- *"Show me all unread messages and tell me which ones are urgent"*
- *"Search my chats for any messages about the contract"*
- *"Forward the last message from @news_channel to my Saved Messages"*
- *"Send the file report.pdf to the Work group"*
- *"Write a digest of @somechannel posts from the last week"*
- *"Who messaged me today?"*

---

## Local data storage

All data is stored locally with restrictive file permissions:

```
~/.mcp-telegram/
├── config.json     # api_id and api_hash
├── session.json    # gramjs session string (equivalent to a Telegram login)
└── downloads/      # files downloaded via the download_file tool
```

To fully reset everything:
```bash
node dist/index.js delete_key
```

This revokes the session on Telegram's servers, deletes `session.json`, and deletes `config.json`. You'll start fresh next time.

To only sign out (keep api credentials):
```bash
node dist/index.js logout
```

After logout, go to **Telegram → Settings → Devices** if you want to confirm the session was removed there too.

---

## Error handling

- **Expired session.** Open the web panel or run `node dist/index.js auth` to sign in again.
- **FLOOD_WAIT.** Telegram rate-limits heavy requests. Short waits are handled automatically by gramjs; longer waits (up to 5 minutes) are retried automatically by a built-in wrapper.
- **Wrong 2FA password.** The web panel lets you re-enter your 2FA password up to 3 times before giving up. The terminal login does the same.

---

## Development

```bash
git clone https://github.com/pokkop/mcp-telegram-local
cd mcp-telegram-local
npm install
npm run build        # compile TypeScript → dist/
npm run dev          # watch mode
node dist/index.js status
```

Source layout:

```
src/
├── index.ts             # entry point: CLI commands + MCP server on stdio
├── auth.ts              # terminal login (phone + QR), MTProto/privacy banner
├── web.ts               # local web panel HTTP server + gramjs login bridge
├── web-page.ts          # full SPA (HTML/CSS/JS) served by web.ts
├── client.ts            # TelegramClient wrapper, JSON serializers, logout
├── tools.ts             # all 11 MCP tools
├── resources.ts         # all 4 MCP resources
├── storage.ts           # ~/.mcp-telegram/ read/write helpers
├── claude.ts            # auto-registration with Claude Code
├── notice.ts            # English MTProto/privacy notices for terminal output
└── suppress-warnings.ts # suppresses gramjs's Node.js localStorage warning
```

TypeScript compiles to ESM (`"type": "module"`) targeting Node 18+. gramjs logging is fully silenced (`LogLevel.NONE`) to prevent any stray output from corrupting the MCP stdio stream.

---

## License

MIT
