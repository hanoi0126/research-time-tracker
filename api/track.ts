import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleEvent } from '../lib/session';
import { EventType, EVENT_CONFIG, ApiResponse } from '../lib/types';

/**
 * リクエストからイベントタイプを取得
 * @param req - Vercelリクエスト
 * @returns イベントタイプ
 */
function getEventType(req: VercelRequest): EventType | null {
  const type = req.query.type as string | undefined;

  if (!type) {
    return null;
  }

  // イベントタイプのバリデーション
  const validTypes: EventType[] = ['start', 'break_start', 'break_end', 'end'];
  if (!validTypes.includes(type as EventType)) {
    return null;
  }

  return type as EventType;
}

/**
 * メインハンドラー
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  // CORSヘッダーを設定（WristOffからのリクエストを許可）
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET,OPTIONS,PATCH,DELETE,POST,PUT'
  );
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  // OPTIONSリクエストの処理（プリフライト）
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // GETとPOSTのみ許可
  if (req.method !== 'GET' && req.method !== 'POST') {
    const response: ApiResponse = {
      success: false,
      error: 'Method not allowed. Use GET or POST.',
    };
    res.status(405).json(response);
    return;
  }

  try {
    // イベントタイプの取得とバリデーション
    const eventType = getEventType(req);

    if (!eventType) {
      const response: ApiResponse = {
        success: false,
        error:
          'Invalid or missing "type" parameter. Valid values: start, break_start, break_end, end',
      };
      res.status(400).json(response);
      return;
    }

    // イベントを処理
    const { sessionId, timestamp } = await handleEvent(eventType);

    // 成功レスポンス
    const eventInfo = EVENT_CONFIG[eventType];
    const response: ApiResponse = {
      success: true,
      message: `${eventInfo.emoji} ${eventInfo.label}を記録しました`,
      sessionId,
      timestamp,
    };

    res.status(200).json(response);
  } catch (error) {
    console.error('Error processing request:', error);

    // エラーメッセージを判定
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    // バリデーションエラー（400）とサーバーエラー（500）を区別
    const isValidationError =
      errorMessage.includes('既に研究セッション') ||
      errorMessage.includes('進行中の研究セッション') ||
      errorMessage.includes('休憩中') ||
      errorMessage.includes('研究が進行中ではありません');

    const statusCode = isValidationError ? 400 : 500;

    const response: ApiResponse = {
      success: false,
      error: statusCode === 500 ? `Failed to process request: ${errorMessage}` : errorMessage,
    };

    res.status(statusCode).json(response);
  }
}
