<div align="center">
  <img src="logo/logo.png" alt="Research Time Tracker Logo" width="200">

  # Research Time Tracker

  WristOff から研究時間を打刻して、Notion DB に記録するサーバーレス API
</div>

## 機能

- 研究セッションの開始/終了を記録
- 休憩時間の自動累積計算
- 正味研究時間の自動算出
- 日付跨ぎ対応
- 状態遷移のバリデーション

## 技術スタック

- **Runtime:** Node.js 20.x
- **言語:** TypeScript 5.x
- **SDK:** @notionhq/client ^2.2.15
- **Deploy:** Vercel (Serverless)

## セットアップ

### 1. リポジトリのクローン

```bash
git clone https://github.com/yourusername/research-time-tracker.git
cd research-time-tracker
```

### 2. 依存関係のインストール

```bash
npm install
```

### 3. Notion Integration の作成

1. [Notion Integrations](https://www.notion.so/my-integrations) にアクセス
2. 「New integration」をクリック
3. 設定:
   - **Name:** `Research Time Tracker`
   - **Associated workspace:** 自分のワークスペース
   - **Capabilities:** ✅ Read content, ✅ Insert content, ✅ Update content
4. 作成後、**Internal Integration Secret** をコピー（後で使用）

### 4. Notion DB の準備

既存の `⏱️ Research Achievements` データベースに以下のプロパティが存在することを確認:

| プロパティ名 | タイプ | 説明 |
|-------------|--------|------|
| Session | Title | セッション名 |
| Week Label | Formula | `formatDate(prop("Start Time"), "YYYY-[W]WW")` |
| Month Label | Formula | `formatDate(prop("Start Time"), "YYYY-MM")` |
| Status | Select | `🔄 進行中` / `☕ 休憩中` / `✅ 完了` |
| Start Time | Date | 研究開始時刻 |
| End Time | Date | 研究終了時刻 |
| Total Break (min) | Number | 休憩時間の累積 |
| Last Event Time | Date | 最後のイベント発生時刻 |
| Total Duration | Formula | `dateBetween(prop("End Time"), prop("Start Time"), "minutes")` |
| Net Research Time | Formula | `prop("Total Duration") - prop("Total Break (min)")` |

### 5. Notion DB に Integration を接続

1. データベースページを開く
2. 右上の「…」→「コネクトを追加」
3. 作成した Integration を選択

### 6. DATABASE_ID の取得

データベースの URL から DATABASE_ID を取得:

```
https://notion.so/{workspace}/740932eb4ed640c391dccd705d37c170?v=...
                              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                              これがDATABASE_ID
```

### 7. 環境変数の設定

ローカル開発の場合、`.env` ファイルを作成:

```bash
NOTION_TOKEN=secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
DATABASE_ID=740932eb4ed640c391dccd705d37c170
```

### 8. ローカルでの動作確認

```bash
npm run dev
```

別のターミナルでテスト:

```bash
curl "http://localhost:3000/api/track?type=start"
```

## Vercel へのデプロイ

### 1. Vercel CLI のインストール

```bash
npm install -g vercel
```

### 2. Vercel にログイン

```bash
vercel login
```

### 3. デプロイ

```bash
vercel
```

### 4. 環境変数の設定

```bash
vercel env add NOTION_TOKEN production
# → Integration Secret を入力

vercel env add DATABASE_ID production
# → DATABASE_ID を入力
```

### 5. 本番デプロイ

```bash
vercel --prod
```

デプロイ完了後、表示される URL をメモしてください。

## WristOff の設定

デプロイした URL を使って、WristOff に以下のボタンを設定:

### 🚀 研究開始

- **Name:** 研究開始
- **URL:** `https://your-app.vercel.app/api/track?type=start`
- **Method:** GET

### ☕ 休憩開始

- **Name:** 休憩開始
- **URL:** `https://your-app.vercel.app/api/track?type=break_start`
- **Method:** GET

### 💪 休憩終了

- **Name:** 休憩終了
- **URL:** `https://your-app.vercel.app/api/track?type=break_end`
- **Method:** GET

### 🏁 研究終了

- **Name:** 研究終了
- **URL:** `https://your-app.vercel.app/api/track?type=end`
- **Method:** GET

## API 仕様

### エンドポイント

`GET` または `POST` `/api/track?type={event_type}`

### パラメータ

| パラメータ | 必須 | 値 |
|-----------|------|-----|
| type | ✅ | `start`, `break_start`, `break_end`, `end` |

### レスポンス例

**成功時 (200):**
```json
{
  "success": true,
  "message": "🚀 研究開始を記録しました",
  "sessionId": "1234567890abcdef",
  "timestamp": "2026-01-06T15:30:00.000Z"
}
```

**エラー時 (400):**
```json
{
  "success": false,
  "error": "既に研究セッションが進行中です。先に終了してください。"
}
```

## ディレクトリ構造

```
research-time-tracker/
├── api/
│   └── track.ts          # メインエンドポイント
├── lib/
│   ├── notion.ts         # Notion Client初期化
│   ├── session.ts        # セッション管理ロジック
│   ├── types.ts          # TypeScript型定義
│   └── utils.ts          # ユーティリティ関数
├── .gitignore
├── package.json
├── tsconfig.json
├── vercel.json
└── README.md
```

## 状態遷移

```
なし → [start] → 🔄 進行中 → [break_start] → ☕ 休憩中
                     ↑                           ↓
                     └─────── [break_end] ───────┘
                     ↓
                  [end] → ✅ 完了
```

## ライセンス

MIT
