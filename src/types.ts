export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type Article = {
  title: string;
  link: string;
  pubDate?: string;
  contentSnippet?: string;
};

export type AgentAction = "fetch_news" | "use_history" | "chat";
