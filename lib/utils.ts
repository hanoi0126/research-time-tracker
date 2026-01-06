/**
 * 日時フォーマットのユーティリティ関数
 */

/**
 * UTC時刻をJST（日本標準時）に変換
 * @param date - UTC時刻のDateオブジェクト
 * @returns JST時刻のDateオブジェクト
 */
function toJST(date: Date = new Date()): Date {
  // UTC時刻に9時間（32400000ミリ秒）を加算してJSTに変換
  const jstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return jstDate;
}

/**
 * ISO 8601形式のタイムスタンプを取得（日本時間）
 * @returns ISO 8601形式の文字列 (例: 2026-01-06T23:00:00.000+09:00)
 */
export function getCurrentTimestamp(): string {
  const now = new Date();
  const jst = toJST(now);

  // ISO 8601形式で出力（+09:00タイムゾーン付き）
  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  const hours = String(jst.getUTCHours()).padStart(2, '0');
  const minutes = String(jst.getUTCMinutes()).padStart(2, '0');
  const seconds = String(jst.getUTCSeconds()).padStart(2, '0');
  const milliseconds = String(jst.getUTCMilliseconds()).padStart(3, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${milliseconds}+09:00`;
}

/**
 * セッション名を生成
 * @param timestamp - ISO 8601形式のタイムスタンプ（オプション）
 * @returns フォーマット済みセッション名 (例: @2026年01月06日 23:00)
 */
export function generateSessionName(timestamp?: string): string {
  const date = timestamp ? new Date(timestamp) : new Date();
  const jst = toJST(date);

  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  const hours = String(jst.getUTCHours()).padStart(2, '0');
  const minutes = String(jst.getUTCMinutes()).padStart(2, '0');

  return `@${year}年${month}月${day}日 ${hours}:${minutes}`;
}

/**
 * イベント履歴用のタイムスタンプを生成
 * @param timestamp - ISO 8601形式のタイムスタンプ（オプション）
 * @returns フォーマット済みタイムスタンプ (例: 2026-01-06 23:00:00)
 */
export function formatEventTimestamp(timestamp?: string): string {
  const date = timestamp ? new Date(timestamp) : new Date();
  const jst = toJST(date);

  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  const hours = String(jst.getUTCHours()).padStart(2, '0');
  const minutes = String(jst.getUTCMinutes()).padStart(2, '0');
  const seconds = String(jst.getUTCSeconds()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * 2つの日時の差分を分単位で計算
 * @param startTime - 開始時刻（ISO 8601形式）
 * @param endTime - 終了時刻（ISO 8601形式）
 * @returns 差分（分）
 */
export function calculateMinutesDiff(startTime: string, endTime: string): number {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const diffMs = end.getTime() - start.getTime();
  return Math.round(diffMs / 1000 / 60);
}
