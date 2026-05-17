import type { ChatMessage } from "./types.js";

const MAX_HISTORY_MESSAGES = 10;
const histories = new Map<string, ChatMessage[]>();

export function getHistory(key: string): ChatMessage[] {
  return histories.get(key)?.slice() ?? [];
}

export function addMessage(key: string, message: ChatMessage): void {
  const current = histories.get(key) ?? [];
  histories.set(key, [...current, message].slice(-MAX_HISTORY_MESSAGES));
}

export function clearHistory(key: string): void {
  histories.delete(key);
}
