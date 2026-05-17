# Fashion News Agent 要件定義書

## 1. 概要

DiscordでBotに話しかけると、ファッション関連の最新ニュースを取得し、AIが日本語で要約・分類して返答するミニAIエージェントを作成する。

最初の目的は、商用レベルの完成品ではなく、以下のAIエージェント体験を最小構成で動かすこと。

```text
Discordで話しかける
↓
1つのニュース取得APIを叩く
↓
AIが要約する
↓
その後も会話できる
```

OpenAI APIはResponses APIを使用する。Responses APIは会話状態の管理や、前回応答を使ったマルチターン会話に対応している。

参考: OpenAI Responses / conversation state  
https://developers.openai.com/api/docs/guides/conversation-state

Discord Botは `discord.js` を使用する。DiscordではBotが受け取るイベントを制御するためにGateway Intentsを指定する必要がある。

参考: discord.js Gateway Intents  
https://discordjs.guide/popular-topics/intents

---

## 2. 作るもの

### 名称

Fashion News Agent

### 利用イメージ

DiscordでBotにメンションする。

```text
@FashionAgent 今日のファッションニュース教えて
```

Botが返信する。

```text
🧥 Fashion News Digest

1. Luxury
タイトル: ...
要約: ...
見るポイント: ...
URL: ...

2. Street / Culture
タイトル: ...
要約: ...
見るポイント: ...
URL: ...

AIメモ:
今日はラグジュアリーと若年層向けキャンペーンの話題が目立ちます。
```

続けて会話できる。

```text
さっきの中で一番重要なのは？
```

```text
3番をX投稿っぽくして
```

```text
日本ブランドだけで見直して
```

---

## 3. MVPスコープ

### 実装すること

- Discord Botとして動作する
- Botにメンションされたら処理を開始する
- ユーザーの入力内容を受け取る
- Google News RSSを1つのニュース取得元として使用する
- ユーザー入力から検索クエリを作る
- RSSからニュース記事候補を取得する
- OpenAI APIでニュースを日本語に要約・分類する
- 会話履歴をメモリ上に保持する
- 直前のニュース要約をもとに追加質問へ回答できる
- TypeScriptで実装する
- `.env` でAPIキーを管理する

### 実装しないこと

- DB永続化
- 管理画面
- Slack対応
- スケジュール投稿
- 認証・ログイン機能
- 複数ニュースAPIの切り替え
- Function Calling
- Codex app-server連携
- Notion保存
- GitHub連携
- 本文スクレイピング
- 記事全文の転載

---

## 4. 技術スタック

- Node.js
- TypeScript
- discord.js
- OpenAI Node SDK
- rss-parser
- dotenv
- tsx

---

## 5. ディレクトリ構成

```text
fashion-news-agent/
  package.json
  tsconfig.json
  .env.example
  README.md
  docs/
    requirements.md
  src/
    index.ts
    agent.ts
    news.ts
    memory.ts
    types.ts
```

---

## 6. 環境変数

`.env.example` を作成する。

```env
OPENAI_API_KEY=
DISCORD_BOT_TOKEN=
OPENAI_MODEL=gpt-5.5
```

---

## 7. package.json

以下のような構成にする。

```json
{
  "scripts": {
    "dev": "tsx src/index.ts",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "discord.js": "latest",
    "dotenv": "latest",
    "openai": "latest",
    "rss-parser": "latest"
  },
  "devDependencies": {
    "@types/node": "latest",
    "tsx": "latest",
    "typescript": "latest"
  }
}
```

---

## 8. 機能要件

## 8.1 Discord Bot起動

### 要件

- `DISCORD_BOT_TOKEN` を使ってDiscord Botにログインする
- Bot起動時にコンソールへログイン名を表示する
- Bot自身のメッセージには反応しない
- Botにメンションされたメッセージだけ処理する

### 必要なIntent

- `GatewayIntentBits.Guilds`
- `GatewayIntentBits.GuildMessages`
- `GatewayIntentBits.MessageContent`

### 注意

開発者ポータル側でもMessage Content Intentを有効化する必要がある。

---

## 8.2 メッセージ受付

### 入力例

```text
@FashionAgent 今日のファッションニュース教えて
```

```text
@FashionAgent ラグジュアリー中心で
```

```text
@FashionAgent 日本ブランドだけ
```

```text
@FashionAgent さっきの3番を詳しく
```

### 処理

- メンション部分を除去する
- 空文字の場合は簡単なヘルプを返す
- 会話IDを作成する
- 会話履歴を取得する
- AIエージェント処理へ渡す
- 返信をDiscordに投稿する
- ユーザー発話とBot返信を履歴に保存する

### 会話ID

以下の組み合わせで作る。

```ts
const conversationKey = `${message.guildId}:${message.channelId}:${message.author.id}`;
```

---

## 8.3 会話履歴

### 要件

- DBは使わず、メモリ上の `Map` に保存する
- ユーザーごと・チャンネルごとに履歴を分ける
- 直近10件だけ保持する
- Bot再起動時に履歴が消えてもよい

### 型

```ts
export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};
```

### API

```ts
export function getHistory(key: string): ChatMessage[];
export function addMessage(key: string, message: ChatMessage): void;
export function clearHistory(key: string): void;
```

---

## 8.4 ニュース取得

### 要件

Google News RSSを使用する。

RSS URL形式:

```text
https://news.google.com/rss/search?q={query}&hl=ja&gl=JP&ceid=JP:ja
```

### 実装

`rss-parser` を使ってRSSを取得・パースする。

### 取得件数

最大10件。

### Article型

```ts
export type Article = {
  title: string;
  link: string;
  pubDate?: string;
  contentSnippet?: string;
};
```

### 関数

```ts
export async function fetchFashionNews(query: string): Promise<Article[]>;
```

### 注意

- 記事本文のスクレイピングはしない
- タイトル、URL、公開日、スニペットのみ使う
- 記事全文を転載しない

---

## 8.5 AIアクション判定

ユーザー入力に応じて、新しくニュースを取得するか、会話履歴から回答するかを判定する。

### Action型

```ts
export type AgentAction = "fetch_news" | "use_history" | "chat";
```

### 判定基準

#### fetch_news

新しくニュースを取得する。

例:

```text
今日のニュース
最新のファッションニュース
ラグジュアリー中心で
日本ブランドだけ
ストリート系
ビューティー寄り
海外ニュース中心
```

#### use_history

直前のニュース結果を使って答える。

例:

```text
さっきの3番を詳しく
一番重要なのは？
X投稿っぽくして
もっと短く
ビジネス視点で解説して
```

#### chat

ニュース取得でも履歴深掘りでもない通常会話。

例:

```text
このBotって何ができる？
おすすめの聞き方は？
```

### 関数

```ts
async function decideAction(
  userMessage: string,
  history: ChatMessage[]
): Promise<AgentAction>;
```

---

## 8.6 検索クエリ生成

### 要件

ユーザー入力からGoogle News RSS用の検索クエリを生成する。

### 例

| ユーザー入力 | 検索クエリ例 |
|---|---|
| 今日のファッションニュース | ファッション OR アパレル OR ラグジュアリー |
| ラグジュアリー中心で | luxury fashion OR luxury brand |
| 日本ブランドだけ | 日本 ファッション ブランド |
| ストリート系 | streetwear OR sneaker OR fashion |
| ビューティー寄り | beauty fashion OR cosmetics brand |
| 海外ニュース中心 | global fashion industry OR luxury fashion |

### 関数

```ts
async function createSearchQuery(
  userMessage: string,
  history: ChatMessage[]
): Promise<string>;
```

### 注意

- 返答は検索クエリ文字列のみ
- 余計な説明文を含めない
- クエリが空にならないようにフォールバックを用意する

フォールバック:

```text
ファッション OR アパレル OR ラグジュアリー
```

---

## 8.7 ニュース要約

### 要件

取得したニュース候補から、ユーザー依頼に合うものを3〜5件選んで日本語で要約する。

### 出力形式

```text
🧥 Fashion News Digest

1. カテゴリ
タイトル:
要約:
見るポイント:
URL:

2. カテゴリ
タイトル:
要約:
見るポイント:
URL:

AIメモ:
...
```

### ルール

- 1件あたり短くまとめる
- URLを必ず残す
- 記事本文を長く引用しない
- ファッション業界の文脈で「なぜ注目か」を書く
- 同じようなニュースが複数ある場合は統合する
- 不確かなことは断定しない

### 関数

```ts
async function summarizeNews(
  userMessage: string,
  history: ChatMessage[],
  articles: Article[]
): Promise<string>;
```

---

## 8.8 履歴を使った追加回答

### 要件

直前のニュース要約や会話履歴をもとに追加質問へ回答する。

### 入力例

```text
さっきの中で一番重要なのは？
```

```text
3番をX投稿っぽくして
```

```text
もっと短くして
```

```text
ビジネス的に見るとどう？
```

### 関数

```ts
async function answerWithHistory(
  userMessage: string,
  history: ChatMessage[]
): Promise<string>;
```

### 注意

履歴だけでは答えられない場合は、新しくニュース取得が必要な旨を自然に伝える。

---

## 8.9 通常会話

### 要件

ニュース取得でも履歴深掘りでもない場合、Botの使い方やファッションニュースについて短く回答する。

### 関数

```ts
async function normalChat(
  userMessage: string,
  history: ChatMessage[]
): Promise<string>;
```

---

## 9. agent.ts の責務

`agent.ts` は以下を担当する。

- ユーザー入力を受け取る
- 会話履歴を参照する
- アクションを判定する
- 必要なら検索クエリを作る
- ニュースを取得する
- ニュースを要約する
- 履歴ベースの追加回答を返す
- 通常会話を返す

### 公開関数

```ts
export async function runFashionAgent(
  userMessage: string,
  history: ChatMessage[]
): Promise<string>;
```

---

## 10. エラーハンドリング

### Discord側

- 例外が起きたらログに出す
- ユーザーには以下を返す

```text
エラーが発生しました。ログを確認してください。
```

### RSS取得失敗

```text
ニュース取得に失敗しました。少し時間を置いて再度試してください。
```

### OpenAI API失敗

```text
AI要約に失敗しました。少し時間を置いて再度試してください。
```

### ニュースが0件

```text
該当するニュースが見つかりませんでした。条件を少し変えて試してください。
```

---

## 11. セキュリティ要件

- `.env` をGit管理しない
- `.env.example` のみコミットする
- Discord Bot Tokenをログ出力しない
- OpenAI API Keyをログ出力しない
- ユーザー入力をそのままコマンド実行しない
- 外部URL本文のスクレイピングはしない
- 取得記事の全文転載はしない

---

## 12. 非機能要件

### 応答速度

- 通常は10〜20秒以内の返信を目指す
- 処理中は `sendTyping()` を使う

### コスト

- 1回の会話でOpenAI API呼び出しは最大3回程度に抑える
  - アクション判定
  - 検索クエリ生成
  - 要約または履歴回答

### 保守性

- ファイルを責務ごとに分ける
- 型を `types.ts` に集約する
- 関数名はわかりやすくする
- まずはシンプルな実装を優先する

---

## 13. 受け入れ条件

以下ができたらMVP完了。

### 起動

```bash
npm run dev
```

でBotが起動する。

### ニュース取得

Discordで以下を送る。

```text
@FashionAgent 今日のファッションニュース教えて
```

Botが3〜5件のニュース要約を返す。

### 条件変更

```text
@FashionAgent ラグジュアリー中心で
```

Botがラグジュアリー寄りのニュースを返す。

### 会話継続

ニュース要約後に以下を送る。

```text
さっきの中で一番重要なのは？
```

Botが直前の要約をもとに回答する。

### SNS変換

```text
3番をX投稿っぽくして
```

Botが直前の3番のニュースをもとにX投稿風の文章を返す。

### エラー時

API失敗時にBotが落ちず、ユーザーにエラーメッセージを返す。

---

## 14. 実装順序

### Step 1

プロジェクト作成。

```bash
mkdir fashion-news-agent
cd fashion-news-agent
npm init -y
npm install discord.js dotenv openai rss-parser
npm install -D typescript tsx @types/node
npx tsc --init
```

### Step 2

`.env.example` を作る。

### Step 3

`types.ts` を作る。

### Step 4

`memory.ts` を作る。

### Step 5

`news.ts` を作る。

### Step 6

`agent.ts` を作る。

### Step 7

`index.ts` でDiscord Botを作る。

### Step 8

Discord Developer PortalでBotを作成し、Tokenを `.env` に設定する。

### Step 9

Botをテストサーバーに招待する。

### Step 10

`npm run dev` で起動し、メンションでテストする。

---

## 15. 将来拡張

MVP後に追加してよいもの。

- Slack対応
- 毎朝9時の自動投稿
- SQLite / Supabase / DynamoDBで履歴保存
- お気に入りニュース保存
- Notion連携
- カテゴリ別ニュース
- 日本語メディア / 海外メディア切り替え
- GNews API / NewsAPI / SerpAPI / Tavily対応
- URLを渡したら記事要約
- 週次まとめ
- X投稿案生成
- 管理画面
- Function Calling化

---

## 16. Codexへの実装指示

この要件に従って、TypeScriptでMVPを実装してください。

優先順位は以下です。

1. まず動くこと
2. Discordでメンションしてニュース要約が返ること
3. 直前の会話を使って追加質問に答えられること
4. コードが読みやすいこと
5. 余計な機能を入れすぎないこと

DB、Slack、管理画面、スケジュール投稿、Function Callingは今回実装しないでください。
