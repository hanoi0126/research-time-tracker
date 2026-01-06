# Research Time Tracker 要件定義書

## 概要
[WristOff](https://wristoff.com/) から研究時間を打刻して、Notion DB に記録するサーバーレス API

**設計方針:**
- 1レコード = 1研究セッション（研究開始〜研究終了）
- 各セッションのページ内にイベント履歴を時系列で記録（日時含む）
- `Last Event Time` を使って休憩時間を段階的に計算
- 研究終了時に正味研究時間を自動算出

**主な機能:**
- 4種類のイベント記録（研究開始/休憩開始/休憩終了/研究終了）
- タイムスタンプの自動記録（日時含む、日付跨ぎ対応）
- 休憩時間の自動累積計算
- 正味研究時間の自動算出
- 状態遷移のバリデーション
- 週・月ごとの集計ラベル自動生成

---

## 技術スタック

| 項目 | 技術 |
| --- | --- |
| Runtime | Node.js 20.x |
| 言語 | TypeScript 5.x |
| SDK | @notionhq/client ^2.2.15 |
| Deploy | Vercel (Serverless) |
| 環境変数管理 | Vercel Environment Variables |

---

## ディレクトリ構造

```
research-time-tracker/
├── api/
│   └── track.ts          # メインエンドポイント
├── lib/
│   ├── notion.ts         # Notion Client初期化
│   ├── session.ts        # セッション管理ロジック
│   ├── types.ts          # TypeScript型定義
│   └── utils.ts          # ユーティリティ関数（日時フォーマット）
├── .gitignore
├── package.json
├── tsconfig.json
├── vercel.json          # Vercel設定
└── README.md
```

---

## 環境変数

| 変数名 | 説明 | 取得方法 |
| --- | --- | --- |
| `NOTION_TOKEN` | Notion Integration Token | [Notion Integrations](https://www.notion.so/my-integrations) から作成 |
| `DATABASE_ID` | Research Achievements DB ID | DBのURLから取得（32文字の英数字） |

**DATABASE_ID の取得方法:**
```
https://notion.so/{workspace}/740932eb4ed640c391dccd705d37c170?v=...
                              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                              これがDATABASE_ID
```

---

## 仕様

### API エンドポイント

**エンドポイント:** `POST` / `GET` `/api/track`  
Apple Watch からリクエストされるため `GET` と `POST` 両方を許可

#### クエリパラメータ

| パラメータ | 必須 | 内容 | 例 |
|------------|------|------|-----|
| `type` | ✅ | イベントタイプ | `start`, `break_start`, `break_end`, `end` |

**イベントタイプ一覧:**

| type | 表示名 | 説明 |
|------|--------|------|
| `start` | 🚀 研究開始 | 新規セッションを作成 |
| `break_start` | ☕ 休憩開始 | 休憩を開始 |
| `break_end` | 💪 休憩終了 | 休憩を終了（休憩時間を累積） |
| `end` | 🏁 研究終了 | セッションを完了 |

#### リクエスト例

```
GET https://your-app.vercel.app/api/track?type=start
```

#### レスポンス例

**成功時 (200):**
```json
{
  "success": true,
  "message": "🚀 研究開始を記録しました",
  "sessionId": "1234567890abcdef",
  "timestamp": "2026-01-06T15:30:00.000Z"
}
```

**エラー時 (400 - バリデーションエラー):**
```json
{
  "success": false,
  "error": "既に研究セッションが進行中です。先に終了してください。"
}
```

**エラー時 (500 - サーバーエラー):**
```json
{
  "success": false,
  "error": "Failed to process request: [詳細]"
}
```

---

### Notion DB 構成

**データベース名:** `⏱️ Research Achievements`

#### プロパティスキーマ

| プロパティ名 | タイプ | 説明 | 設定値・計算式 |
|-------------|--------|------|---------------|
| **Session** | Title | セッション名 | 自動生成: `@YYYY年MM月DD日 HH:MM` |
| **Week Label** | Formula | 週ごとの集計用 | `formatDate(prop("Start Time"), "YYYY-[W]WW")` |
| **Month Label** | Formula | 月ごとの集計用 | `formatDate(prop("Start Time"), "YYYY-MM")` |
| **Status** | Select | 現在の状態 | `🔄 進行中` / `☕ 休憩中` / `✅ 完了` |
| **Start Time** | Date | 研究開始時刻 | ISO 8601形式のタイムスタンプ（時刻含む） |
| **End Time** | Date | 研究終了時刻 | ISO 8601形式のタイムスタンプ（時刻含む） |
| **Total Break (min)** | Number | 休憩時間の累積合計（分） | APIで計算して更新 |
| **Last Event Time** | Date | 最後のイベント発生時刻 | イベントごとに更新 |
| **Total Duration** | Formula | 開始〜終了の総時間（分） | `dateBetween(prop("End Time"), prop("Start Time"), "minutes")` |
| **Net Research Time** | Formula | 正味研究時間（分） | `prop("Total Duration") - prop("Total Break (min)")` |

#### ページコンテンツ構造

各セッションページ内にBulleted Listとしてイベント履歴を記録:

```
📄 @2026年01月06日 23:00
  • 2026-01-06 23:00:00 🚀 研究開始
  • 2026-01-06 23:45:00 ☕ 休憩開始
  • 2026-01-07 00:00:00 💪 休憩終了
  • 2026-01-07 00:30:00 ☕ 休憩開始
  • 2026-01-07 00:45:00 💪 休憩終了
  • 2026-01-07 02:00:00 🏁 研究終了
```

**フォーマット:** `YYYY-MM-DD HH:MM:SS [絵文字] イベント名`

---

### 休憩時間計算ロジック

`Last Event Time` を使った段階的な計算方式:

1. **研究開始** (`start`)
   - `Last Event Time` = 現在時刻
   - `Total Break (min)` = 0

2. **休憩開始** (`break_start`)
   - `Last Event Time` = 現在時刻（休憩開始時刻を記録）
   - `Total Break (min)` = 変更なし

3. **休憩終了** (`break_end`)
   - 休憩時間 = 現在時刻 - `Last Event Time`
   - `Total Break (min)` += 休憩時間（分単位）
   - `Last Event Time` = 現在時刻

4. **研究終了** (`end`)
   - `End Time` = 現在時刻
   - `Last Event Time` = 現在時刻
   - `Total Duration` と `Net Research Time` はFormulaで自動計算

**計算例:**
```
23:00 研究開始 → Last Event Time = 23:00, Total Break = 0
23:45 休憩開始 → Last Event Time = 23:45
00:00 休憩終了 → Total Break = 0 + 15 = 15, Last Event Time = 00:00
00:30 休憩開始 → Last Event Time = 00:30
00:45 休憩終了 → Total Break = 15 + 15 = 30, Last Event Time = 00:45
02:00 研究終了 → End Time = 02:00
              → Total Duration = 180分
              → Net Research Time = 180 - 30 = 150分
```

---

### 状態遷移ルール

```mermaid
stateDiagram-v2
    [*] --> 進行中: start
    進行中 --> 休憩中: break_start
    休憩中 --> 進行中: break_end
    進行中 --> 完了: end
    完了 --> [*]
```

**状態遷移表:**

| 現在の状態 | イベント | 次の状態 | 更新内容 |
|-----------|---------|---------|---------|
| なし | `start` | 🔄 進行中 | 新規セッション作成、Start Time & Last Event Time 設定 |
| 🔄 進行中 | `break_start` | ☕ 休憩中 | Last Event Time 更新 |
| ☕ 休憩中 | `break_end` | 🔄 進行中 | Total Break (min) 加算、Last Event Time 更新 |
| 🔄 進行中 | `end` | ✅ 完了 | End Time & Last Event Time 設定 |

---

### バリデーションルール

| イベント | 前提条件 | エラーメッセージ |
|---------|---------|----------------|
| **研究開始** (`start`) | 進行中のセッションが存在しない | `既に研究セッションが進行中です。先に終了してください。` |
| **休憩開始** (`break_start`) | Status = `🔄 進行中` | `進行中の研究セッションがありません。先に研究を開始してください。`<br>または<br>`研究が進行中ではありません。` |
| **休憩終了** (`break_end`) | Status = `☕ 休憩中` | `進行中の研究セッションがありません。`<br>または<br>`休憩中ではありません。先に休憩を開始してください。` |
| **研究終了** (`end`) | Status = `🔄 進行中` | `進行中の研究セッションがありません。`<br>または<br>`休憩中です。先に休憩を終了してください。` |

---

## 動作フロー

### 正常系: 3時間の研究セッション（日付跨ぎ・複数休憩あり）

1. **2026-01-06 23:00** - 「研究開始」をタップ
   - 新規ページ作成: `@2026年01月06日 23:00`
   - Status: `🔄 進行中`
   - Start Time: `2026-01-06T23:00:00+09:00`
   - Last Event Time: `2026-01-06T23:00:00+09:00`
   - Total Break (min): `0`
   - ページ内容:
     ```
     • 2026-01-06 23:00:00 🚀 研究開始
     ```

2. **2026-01-06 23:45** - 「休憩開始」をタップ
   - Status: `☕ 休憩中`
   - Last Event Time: `2026-01-06T23:45:00+09:00`
   - ページ内容に追記:
     ```
     • 2026-01-06 23:45:00 ☕ 休憩開始
     ```

3. **2026-01-07 00:00** - 「休憩終了」をタップ（日付跨ぎ）
   - Status: `🔄 進行中`
   - Total Break (min): `0 + 15 = 15`
   - Last Event Time: `2026-01-07T00:00:00+09:00`
   - ページ内容に追記:
     ```
     • 2026-01-07 00:00:00 💪 休憩終了
     ```

4. **2026-01-07 00:30** - 「休憩開始」をタップ
   - Status: `☕ 休憩中`
   - Last Event Time: `2026-01-07T00:30:00+09:00`
   - ページ内容に追記:
     ```
     • 2026-01-07 00:30:00 ☕ 休憩開始
     ```

5. **2026-01-07 00:45** - 「休憩終了」をタップ
   - Status: `🔄 進行中`
   - Total Break (min): `15 + 15 = 30`
   - Last Event Time: `2026-01-07T00:45:00+09:00`
   - ページ内容に追記:
     ```
     • 2026-01-07 00:45:00 💪 休憩終了
     ```

6. **2026-01-07 02:00** - 「研究終了」をタップ
   - Status: `✅ 完了`
   - End Time: `2026-01-07T02:00:00+09:00`
   - Last Event Time: `2026-01-07T02:00:00+09:00`
   - Total Duration: `180` (分) ※Formula自動計算
   - Net Research Time: `150` (分) ※Formula自動計算
   - ページ内容に追記:
     ```
     • 2026-01-07 02:00:00 🏁 研究終了
     ```

---

## エラーケース

### ケース1: 研究開始前に休憩開始

```bash
GET /api/track?type=break_start
```

**レスポンス (400):**
```json
{
  "success": false,
  "error": "進行中の研究セッションがありません。先に研究を開始してください。"
}
```

### ケース2: 休憩中に研究終了

```bash
GET /api/track?type=start         # 研究開始
GET /api/track?type=break_start   # 休憩開始
GET /api/track?type=end           # 研究終了を試みる
```

**レスポンス (400):**
```json
{
  "success": false,
  "error": "休憩中です。先に休憩を終了してください。"
}
```

### ケース3: 二重に研究開始

```bash
GET /api/track?type=start
GET /api/track?type=start
```

**レスポンス (400):**
```json
{
  "success": false,
  "error": "既に研究セッションが進行中です。先に終了してください。"
}
```

### ケース4: 休憩終了前に休憩開始

```bash
GET /api/track?type=start         # 研究開始
GET /api/track?type=break_start   # 休憩開始
GET /api/track?type=break_start   # 再度休憩開始を試みる
```

**レスポンス (400):**
```json
{
  "success": false,
  "error": "研究が進行中ではありません。"
}
```

---

## デプロイ手順

### 1. Notion Integration作成

1. https://www.notion.so/my-integrations にアクセス
2. 「New integration」をクリック
3. 設定:
   - **Name:** `Research Time Tracker`
   - **Associated workspace:** 自分のワークスペース
   - **Capabilities:** ✅ Read content, ✅ Insert content, ✅ Update content
4. 作成後、**Internal Integration Secret** をコピー（`NOTION_TOKEN`）

### 2. Notion DBに接続

1. 既存の `⏱️ Research Achievements` DBを開く
2. DB右上「…」→「コネクトを追加」→ 作成したIntegrationを選択

### 3. リポジトリ作成 & Vercelデプロイ

```bash
# リポジトリ作成
gh repo create research-time-tracker --private --clone
cd research-time-tracker

# ファイル配置（実装）

# Vercelデプロイ
npm install -g vercel
vercel login
vercel

# 環境変数設定
vercel env add NOTION_TOKEN production
vercel env add DATABASE_ID production

# 本番デプロイ
vercel --prod
```

### 4. 動作確認

```bash
# テストリクエスト
curl "https://your-app.vercel.app/api/track?type=start"

# Notion DBに新規ページが作成されることを確認
```

---

## WristOff設定

各ボタンの設定内容:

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

---

## 今後の拡張案

- 📊 **統計API:** 日/週/月の合計研究時間を取得するエンドポイント
- 🔔 **通知機能:** Slack/Discord連携で研究開始/終了を通知
- 📈 **グラフ生成:** Chart.jsで研究時間の推移を可視化
- 🏷️ **タグ機能:** 研究内容（論文執筆/実験/読書など）をタグ付け
- ⏰ **リマインダー:** 長時間研究後に休憩を促す通知
- 🔙 **取り消し機能:** 誤操作時に最後のイベントを削除
- 📱 **専用アプリ:** WristOffの代わりにネイティブアプリ開発
