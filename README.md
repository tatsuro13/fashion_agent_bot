# Fashion News Agent

![Fashion News Agent banner](assets/fashion-bot-banner.png)

Fashion News Agent is a Discord bot that fetches recent fashion-related news from Google News RSS and summarizes it in Japanese with the OpenAI Responses API.

This project is intentionally small. The goal is to provide a working MVP for the following flow:

```text
Mention the bot in Discord
-> Fetch news candidates from Google News RSS
-> Summarize and classify them with OpenAI
-> Continue the conversation based on recent memory
```

## Features

- Discord bot powered by `discord.js`
- Mention-based message handling
- Google News RSS search
- Japanese news digest generation with OpenAI Responses API
- Simple in-memory conversation history
- Follow-up answers based on the latest digest
- TypeScript implementation
- No database, no article body scraping, no scheduled posting

## Tech Stack

- Node.js
- TypeScript
- pnpm
- discord.js
- OpenAI Node SDK
- rss-parser
- dotenv
- tsx

## Requirements

- Node.js `22.13.1`
- pnpm `10.x`
- Discord bot token
- OpenAI API key

If you use `nodenv`, this repository includes `.node-version`, so `22.13.1` is selected automatically in the project directory.

## Setup

Install dependencies:

```bash
pnpm install
```

Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

Set the required values:

```env
OPENAI_API_KEY=your_openai_api_key
DISCORD_BOT_TOKEN=your_discord_bot_token
OPENAI_MODEL=gpt-5.5
DEBUG_LOG_MESSAGES=false
```

Run the bot:

```bash
pnpm dev
```

Expected startup log:

```text
Logged in as fashion_bot#9451
Waiting for mentions...
```

## Discord App Setup

Create an application in the Discord Developer Portal, then configure it as a guild-installed bot.

### Bot Tab

Enable:

- `Message Content Intent`

Keep these disabled unless you add features that need them:

- `Presence Intent`
- `Server Members Intent`

### Installation Tab

Use these settings for this MVP:

- Installation context: `Guild Install`
- Install link: `Discord Provided Link` while inviting the bot
- Scopes: `bot`
- Permissions:
  - `View Channels`
  - `Send Messages`
  - `Read Message History`

After the bot is added to your server, you can make it private:

1. Set `Install Link` to `None`
2. Save
3. Open the `Bot` tab
4. Turn `Public Bot` off
5. Save

## Usage

Mention the bot in a text channel:

```text
@fashion_bot 今日のファッションニュース教えて
```

More examples:

```text
@fashion_bot ラグジュアリー中心で
@fashion_bot 日本ブランドだけ
@fashion_bot ストリート系で見たい
@fashion_bot さっきの3番をX投稿っぽくして
@fashion_bot 一番重要なのは？
```

The bot only responds to messages that mention it. If Discord inserts a role mention instead of a bot-user mention, the current implementation also accepts a role mention attached to the bot.

## Project Structure

```text
fashion-news-agent/
  assets/
    fashion-bot-banner.png
    fashion-bot-icon.png
  docs/
    fashion-news-agent-requirements.md
  src/
    index.ts
    agent.ts
    news.ts
    memory.ts
    types.ts
  .env.example
  .node-version
  .npmrc
  package.json
  pnpm-lock.yaml
  tsconfig.json
```

## Scripts

```bash
pnpm dev
```

Starts the Discord bot with `tsx`.

```bash
pnpm typecheck
```

Runs TypeScript type checking.

## How It Works

1. `src/index.ts` starts the Discord client and listens for new messages.
2. Mentioned messages are normalized and passed to `runFashionAgent`.
3. `src/agent.ts` decides whether to fetch new news, answer from history, or handle normal chat.
4. `src/news.ts` fetches up to 10 Google News RSS items.
5. OpenAI summarizes 3 to 5 relevant items in Japanese.
6. `src/memory.ts` keeps the latest 10 messages per guild, channel, and user.

## Privacy And Safety

- `.env` and `.env*` files are ignored by Git.
- Only `.env.example` should be committed.
- Discord bot tokens and OpenAI API keys are never logged.
- Discord message content is not logged unless `DEBUG_LOG_MESSAGES=true`.
- The bot does not scrape article bodies.
- The bot uses RSS titles, URLs, dates, and snippets only.
- The bot should not reproduce full article text.

## Troubleshooting

### `Used disallowed intents`

Enable `Message Content Intent` in the Discord Developer Portal:

```text
Application -> Bot -> Privileged Gateway Intents -> Message Content Intent
```

Then save and restart:

```bash
pnpm dev
```

### The bot is online but does not reply

Check the terminal log.

If you see:

```text
mentioned=false
```

Discord did not send the message as a bot-user mention. Make sure you select the bot/app from Discord autocomplete, not only a similarly named role.

This implementation also accepts the bot's role mention, but selecting the bot user is still the clearest way to test.

### `pnpm` cannot switch versions

This project disables pnpm's automatic package-manager version switching with:

```text
manage-package-manager-versions=false
```

If your shell still has a stale command cache, run:

```bash
hash -r
nodenv rehash
pnpm --version
```

pnpm `10.x` is expected.

### No response after a message sent before startup

Discord bots do not process old messages. Start the bot first, wait for:

```text
Waiting for mentions...
```

Then send a new mention message.

## MVP Scope

Implemented:

- Discord bot startup
- Mention-based message handling
- Google News RSS fetching
- Japanese summarization and classification
- In-memory conversation history
- Follow-up answers based on recent history

Not implemented:

- Database persistence
- Admin dashboard
- Slack support
- Scheduled posting
- Article body scraping
- Multiple news provider switching
- Function calling
- Notion or GitHub integration

## License

ISC
