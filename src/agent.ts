import OpenAI from "openai";

import { fetchFashionNews, NewsFetchError } from "./news.js";
import type { AgentAction, Article, ChatMessage } from "./types.js";

const DEFAULT_MODEL = "gpt-5.5";
const DEFAULT_QUERY = "ファッション OR アパレル OR ラグジュアリー";
const MAX_HISTORY_CHARS = 4000;
const MAX_ARTICLE_TEXT_CHARS = 9000;

let openai: OpenAI | undefined;

export class AiResponseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AiResponseError";
  }
}

export async function runFashionAgent(
  userMessage: string,
  history: ChatMessage[],
): Promise<string> {
  try {
    const action = await decideAction(userMessage, history);

    if (action === "fetch_news") {
      const query = await createSearchQuery(userMessage, history);
      const articles = await fetchFashionNews(query);

      if (articles.length === 0) {
        return "該当するニュースが見つかりませんでした。条件を少し変えて試してください。";
      }

      return await summarizeNews(userMessage, history, articles);
    }

    if (action === "use_history") {
      return await answerWithHistory(userMessage, history);
    }

    return await normalChat(userMessage, history);
  } catch (error) {
    if (error instanceof NewsFetchError) {
      return "ニュース取得に失敗しました。少し時間を置いて再度試してください。";
    }

    if (error instanceof AiResponseError) {
      return "AI要約に失敗しました。少し時間を置いて再度試してください。";
    }

    throw error;
  }
}

export async function decideAction(
  userMessage: string,
  history: ChatMessage[],
): Promise<AgentAction> {
  const message = normalizeForMatch(userMessage);
  const hasHistory = history.length > 0;

  if (hasHistory && isHistoryFollowUp(message)) {
    return "use_history";
  }

  if (isNewsRequest(message)) {
    return "fetch_news";
  }

  if (!hasHistory && isHistoryFollowUp(message)) {
    return "use_history";
  }

  return "chat";
}

export async function createSearchQuery(
  userMessage: string,
  _history: ChatMessage[],
): Promise<string> {
  const message = normalizeForMatch(userMessage);

  if (includesAny(message, ["ラグジュアリー", "高級", "luxury"])) {
    return "luxury fashion OR luxury brand OR ラグジュアリー ブランド";
  }

  if (includesAny(message, ["日本ブランド", "日本 ブランド", "国内ブランド", "日本だけ"])) {
    return "日本 ファッション ブランド OR 国内 アパレル";
  }

  if (includesAny(message, ["ストリート", "street", "スニーカー", "sneaker"])) {
    return "streetwear OR sneaker OR ストリート ファッション";
  }

  if (includesAny(message, ["ビューティー", "beauty", "コスメ", "化粧品"])) {
    return "beauty fashion OR cosmetics brand OR ビューティー ブランド";
  }

  if (includesAny(message, ["海外", "グローバル", "global", "world"])) {
    return "global fashion industry OR luxury fashion OR 海外 ファッション";
  }

  if (includesAny(message, ["アパレル", "小売", "リテール", "ec"])) {
    return "ファッション アパレル 小売 OR fashion retail";
  }

  return DEFAULT_QUERY;
}

export async function summarizeNews(
  userMessage: string,
  history: ChatMessage[],
  articles: Article[],
): Promise<string> {
  const input = [
    `ユーザー依頼: ${userMessage}`,
    "",
    "直近の会話履歴:",
    formatHistory(history),
    "",
    "ニュース候補:",
    formatArticles(articles),
  ].join("\n");

  return createTextResponse({
    instructions: [
      "あなたはファッション業界ニュースを読む日本語アナリストです。",
      "与えられたGoogle News RSS候補から、ユーザー依頼に合う記事を3〜5件だけ選んでください。",
      "タイトル、URL、公開日、スニペット以外の情報を推測しすぎないでください。",
      "記事本文の長い引用や転載は禁止です。要約は短く、自分の言葉で書いてください。",
      "同じ話題の候補が複数ある場合は統合し、重複を避けてください。",
      "URLは必ず残してください。不確かなことは断定しないでください。",
      "出力形式は必ず次の形にしてください: 🧥 Fashion News Digest / 番号. カテゴリ / タイトル: / 要約: / 見るポイント: / URL: / AIメモ:",
    ].join("\n"),
    input,
    maxOutputTokens: 1200,
  });
}

export async function answerWithHistory(
  userMessage: string,
  history: ChatMessage[],
): Promise<string> {
  if (history.length === 0) {
    return "直前のニュース要約がまだありません。まず「今日のファッションニュース教えて」のように聞いてください。";
  }

  const input = [
    `ユーザーの追加質問: ${userMessage}`,
    "",
    "直近の会話履歴:",
    formatHistory(history),
  ].join("\n");

  return createTextResponse({
    instructions: [
      "あなたはFashion News Agentです。",
      "直近の会話履歴だけを根拠に、日本語で短く回答してください。",
      "履歴にない記事本文や未確認の事実を作らないでください。",
      "履歴だけでは答えられない場合は、新しくニュース取得が必要な旨を自然に伝えてください。",
      "X投稿風の依頼では、過度な煽りを避け、URLが履歴にある場合は残してください。",
    ].join("\n"),
    input,
    maxOutputTokens: 800,
  });
}

export async function normalChat(
  userMessage: string,
  history: ChatMessage[],
): Promise<string> {
  const input = [
    `ユーザー発話: ${userMessage}`,
    "",
    "直近の会話履歴:",
    formatHistory(history),
  ].join("\n");

  return createTextResponse({
    instructions: [
      "あなたはFashion News Agentです。",
      "できること、聞き方、ファッションニュースの見方について日本語で短く答えてください。",
      "ニュース取得が必要そうなら、メンション付きで『今日のファッションニュース教えて』のように聞けると案内してください。",
    ].join("\n"),
    input,
    maxOutputTokens: 500,
  });
}

async function createTextResponse({
  instructions,
  input,
  maxOutputTokens,
}: {
  instructions: string;
  input: string;
  maxOutputTokens: number;
}): Promise<string> {
  try {
    const client = getOpenAIClient();
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
      instructions,
      input,
      max_output_tokens: maxOutputTokens,
    });

    const text = response.output_text.trim();
    if (!text) {
      throw new Error("OpenAI response did not include output_text.");
    }

    return text;
  } catch (error) {
    throw new AiResponseError("OpenAI response failed.", { cause: error });
  }
}

function getOpenAIClient(): OpenAI {
  if (openai) {
    return openai;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AiResponseError("OPENAI_API_KEY is not set.");
  }

  openai = new OpenAI({ apiKey });
  return openai;
}

function formatHistory(history: ChatMessage[]): string {
  if (history.length === 0) {
    return "なし";
  }

  const text = history
    .slice(-10)
    .map((message) => `${message.role === "user" ? "ユーザー" : "Bot"}: ${message.content}`)
    .join("\n\n");

  return limitText(text, MAX_HISTORY_CHARS);
}

function formatArticles(articles: Article[]): string {
  const text = articles
    .map((article, index) => {
      const lines = [
        `#${index + 1}`,
        `タイトル: ${article.title}`,
        `URL: ${article.link}`,
      ];

      if (article.pubDate) {
        lines.push(`公開日: ${article.pubDate}`);
      }

      if (article.contentSnippet) {
        lines.push(`スニペット: ${article.contentSnippet}`);
      }

      return lines.join("\n");
    })
    .join("\n\n");

  return limitText(text, MAX_ARTICLE_TEXT_CHARS);
}

function isHistoryFollowUp(message: string): boolean {
  return includesAny(message, [
    "さっき",
    "前の",
    "この中",
    "その中",
    "何番",
    "1番",
    "2番",
    "3番",
    "4番",
    "5番",
    "一番重要",
    "重要なの",
    "x投稿",
    "投稿っぽ",
    "詳しく",
    "短く",
    "もっと",
    "ビジネス視点",
    "ビジネス的",
    "解説して",
    "要約し直",
  ]);
}

function isNewsRequest(message: string): boolean {
  return includesAny(message, [
    "ニュース",
    "最新",
    "今日",
    "ファッション",
    "アパレル",
    "ラグジュアリー",
    "日本ブランド",
    "国内ブランド",
    "ストリート",
    "スニーカー",
    "ビューティー",
    "コスメ",
    "海外",
    "グローバル",
    "ブランド",
    "小売",
    "リテール",
    "中心",
    "寄り",
    "だけ",
    "教えて",
    "見直して",
  ]);
}

function includesAny(message: string, keywords: string[]): boolean {
  return keywords.some((keyword) => message.includes(keyword));
}

function normalizeForMatch(value: string): string {
  return value.trim().toLowerCase();
}

function limitText(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return `${value.slice(0, maxChars)}\n...`;
}
