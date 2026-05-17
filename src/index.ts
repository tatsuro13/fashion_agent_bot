import "dotenv/config";

import {
  Client,
  Events,
  GatewayIntentBits,
  type Message,
  type MessageCreateOptions,
} from "discord.js";

import { runFashionAgent } from "./agent.js";
import { addMessage, getHistory } from "./memory.js";

const DISCORD_MESSAGE_LIMIT = 2000;
const SAFE_CHUNK_SIZE = 1900;
const DEBUG_LOG_MESSAGES = process.env.DEBUG_LOG_MESSAGES === "true";

const token = process.env.DISCORD_BOT_TOKEN;

if (!token) {
  console.error("DISCORD_BOT_TOKEN is required.");
  process.exit(1);
}

if (!process.env.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY is required.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  console.log("Waiting for mentions...");
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !client.user) {
    return;
  }

  const mentionInfo = getBotMentionInfo(message, client.user.id, client.user.username);

  if (DEBUG_LOG_MESSAGES) {
    console.log(
      `Message received: guild=${message.guildId ?? "dm"} channel=${message.channelId} author=${message.author.tag} mentioned=${mentionInfo.isMentioned} content=${JSON.stringify(message.content)} mentionIds=${[...message.mentions.users.keys()].join(",") || "none"} roleMentionIds=${mentionInfo.roleMentionIds.join(",") || "none"} botId=${client.user.id}`,
    );
  } else {
    console.log(
      `Message received: guild=${message.guildId ?? "dm"} channel=${message.channelId} author=${message.author.tag} mentioned=${mentionInfo.isMentioned}`,
    );
  }

  if (!mentionInfo.isMentioned) {
    return;
  }

  const userMessage = removeBotMention(
    message.content,
    client.user.id,
    client.user.username,
    mentionInfo.roleMentionIds,
    mentionInfo.usedNameFallback,
  );
  console.log(`Handling mention from ${message.author.tag}.`);

  if (!userMessage) {
    await replyInChunks(
      message,
      "メンションに続けて聞きたい内容を書いてください。例: 今日のファッションニュース教えて / ラグジュアリー中心で / さっきの3番をX投稿っぽくして",
    );
    return;
  }

  const conversationKey = createConversationKey(message);
  const history = getHistory(conversationKey);

  try {
    await message.channel.sendTyping();

    const reply = await runFashionAgent(userMessage, history);
    await replyInChunks(message, reply);
    console.log("Reply sent.");

    addMessage(conversationKey, { role: "user", content: userMessage });
    addMessage(conversationKey, { role: "assistant", content: reply });
  } catch (error) {
    console.error("Failed to handle Discord message:", error);
    await replyInChunks(message, "エラーが発生しました。ログを確認してください。");
  }
});

await client.login(token);

function getBotMentionInfo(
  message: Message,
  botUserId: string,
  botUsername: string,
): { isMentioned: boolean; usedNameFallback: boolean; roleMentionIds: string[] } {
  const hasMentionObject = message.mentions.users.has(botUserId);
  const hasRawMention = new RegExp(`<@!?${botUserId}>`).test(message.content);
  const hasNameFallback = new RegExp(`^@?${escapeRegExp(botUsername)}\\b`, "i").test(
    message.content.trim(),
  );
  const botMember = message.guild?.members.me;
  const roleMentionIds = message.mentions.roles
    .filter((role) => role.name === botUsername || botMember?.roles.cache.has(role.id) === true)
    .map((role) => role.id);

  return {
    isMentioned: hasMentionObject || hasRawMention || hasNameFallback || roleMentionIds.length > 0,
    usedNameFallback: !hasMentionObject && !hasRawMention && hasNameFallback,
    roleMentionIds,
  };
}

function removeBotMention(
  content: string,
  botUserId: string,
  botUsername: string,
  roleMentionIds: string[],
  useNameFallback: boolean,
): string {
  const withoutRawMention = roleMentionIds
    .reduce(
      (current, roleId) => current.replace(new RegExp(`<@&${roleId}>`, "g"), ""),
      content.replace(new RegExp(`<@!?${botUserId}>`, "g"), ""),
    )
    .trim();

  if (!useNameFallback) {
    return withoutRawMention;
  }

  return withoutRawMention
    .replace(new RegExp(`^@?${escapeRegExp(botUsername)}\\b`, "i"), "")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function createConversationKey(message: Message): string {
  return `${message.guildId ?? "dm"}:${message.channelId}:${message.author.id}`;
}

async function replyInChunks(message: Message, content: string): Promise<void> {
  const chunks = splitDiscordMessage(content);
  const firstChunk = chunks[0];

  if (!firstChunk) {
    return;
  }

  await message.reply(createMessageOptions(firstChunk));

  if (!message.channel.isSendable()) {
    return;
  }

  for (const chunk of chunks.slice(1)) {
    await message.channel.send(createMessageOptions(chunk));
  }
}

function createMessageOptions(content: string): MessageCreateOptions {
  return {
    content,
    allowedMentions: {
      repliedUser: false,
    },
  };
}

function splitDiscordMessage(content: string): string[] {
  if (content.length <= DISCORD_MESSAGE_LIMIT) {
    return [content];
  }

  const chunks: string[] = [];
  let current = "";

  for (const line of content.split("\n")) {
    const candidate = current ? `${current}\n${line}` : line;

    if (candidate.length <= SAFE_CHUNK_SIZE) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = "";
    }

    if (line.length <= SAFE_CHUNK_SIZE) {
      current = line;
      continue;
    }

    chunks.push(...splitLongLine(line));
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function splitLongLine(line: string): string[] {
  const chunks: string[] = [];

  for (let index = 0; index < line.length; index += SAFE_CHUNK_SIZE) {
    chunks.push(line.slice(index, index + SAFE_CHUNK_SIZE));
  }

  return chunks;
}
