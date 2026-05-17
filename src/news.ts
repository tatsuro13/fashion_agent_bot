import Parser from "rss-parser";

import type { Article } from "./types.js";

const DEFAULT_QUERY = "ファッション OR アパレル OR ラグジュアリー";
const MAX_ARTICLES = 10;

const parser = new Parser();

export class NewsFetchError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "NewsFetchError";
  }
}

export async function fetchFashionNews(query: string): Promise<Article[]> {
  const normalizedQuery = query.trim() || DEFAULT_QUERY;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
    normalizedQuery,
  )}&hl=ja&gl=JP&ceid=JP:ja`;

  try {
    const feed = await parser.parseURL(url);

    return feed.items
      .slice(0, MAX_ARTICLES)
      .map((item) => {
        const article: Article = {
          title: cleanText(item.title) || "タイトル不明",
          link: item.link ?? "",
        };

        if (item.pubDate) {
          article.pubDate = item.pubDate;
        }

        const snippet = item.contentSnippet ?? item.content;
        if (snippet) {
          article.contentSnippet = cleanText(snippet);
        }

        return article;
      })
      .filter((article) => article.link.length > 0);
  } catch (error) {
    throw new NewsFetchError("Failed to fetch Google News RSS.", {
      cause: error,
    });
  }
}

function cleanText(value: string | undefined): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}
