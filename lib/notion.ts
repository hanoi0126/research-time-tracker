import { Client } from '@notionhq/client';

/**
 * Notion APIクライアントのシングルトンインスタンス
 */
let notionClient: Client | null = null;

/**
 * Notion APIクライアントを取得
 * @returns Notion APIクライアント
 * @throws 環境変数が設定されていない場合にエラー
 */
export function getNotionClient(): Client {
  if (!notionClient) {
    const token = process.env.NOTION_TOKEN;

    if (!token) {
      throw new Error('NOTION_TOKEN environment variable is not set');
    }

    notionClient = new Client({
      auth: token,
    });
  }

  return notionClient;
}

/**
 * データベースIDを取得
 * @returns データベースID
 * @throws 環境変数が設定されていない場合にエラー
 */
export function getDatabaseId(): string {
  const databaseId = process.env.DATABASE_ID;

  if (!databaseId) {
    throw new Error('DATABASE_ID environment variable is not set');
  }

  return databaseId;
}
