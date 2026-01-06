import { getNotionClient, getDatabaseId } from './notion';
import {
  EventType,
  SessionStatus,
  EVENT_CONFIG,
  ActiveSession,
} from './types';
import {
  getCurrentTimestamp,
  generateSessionName,
  formatEventTimestamp,
  calculateMinutesDiff,
} from './utils';

/**
 * アクティブなセッションを取得
 * @returns アクティブなセッション情報、存在しない場合はnull
 */
export async function getActiveSession(): Promise<ActiveSession | null> {
  const notion = getNotionClient();
  const databaseId = getDatabaseId();

  try {
    const response = await notion.databases.query({
      database_id: databaseId,
      filter: {
        or: [
          {
            property: 'Status',
            select: {
              equals: '🔄 進行中',
            },
          },
          {
            property: 'Status',
            select: {
              equals: '☕ 休憩中',
            },
          },
        ],
      },
      sorts: [
        {
          property: 'Start Time',
          direction: 'descending',
        },
      ],
      page_size: 1,
    });

    if (response.results.length === 0) {
      return null;
    }

    const page = response.results[0];

    // Type guard to ensure we have a PageObjectResponse
    if (!('properties' in page)) {
      throw new Error('Invalid page response');
    }

    const properties = page.properties as any;

    return {
      id: page.id,
      status: properties.Status.select.name as SessionStatus,
      lastEventTime: properties['Last Event Time'].date.start,
      totalBreak: properties['Total Break (min)'].number || 0,
    };
  } catch (error) {
    console.error('Failed to get active session:', error);
    throw error;
  }
}

/**
 * 新しいセッションを作成
 * @param timestamp - セッション開始時刻
 * @returns 作成されたセッションのID
 */
export async function createSession(timestamp: string): Promise<string> {
  const notion = getNotionClient();
  const databaseId = getDatabaseId();
  const sessionName = generateSessionName(timestamp);
  const eventTimestamp = formatEventTimestamp(timestamp);
  const eventInfo = EVENT_CONFIG.start;

  try {
    const response = await notion.pages.create({
      parent: {
        database_id: databaseId,
      },
      properties: {
        Session: {
          title: [
            {
              text: {
                content: sessionName,
              },
            },
          ],
        },
        Status: {
          select: {
            name: '🔄 進行中',
          },
        },
        'Start Time': {
          date: {
            start: timestamp,
          },
        },
        'Last Event Time': {
          date: {
            start: timestamp,
          },
        },
        'Total Break (min)': {
          number: 0,
        },
      },
      children: [
        {
          object: 'block',
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content: `${eventTimestamp} ${eventInfo.emoji} ${eventInfo.label}`,
                },
              },
            ],
          },
        },
      ],
    });

    return response.id;
  } catch (error) {
    console.error('Failed to create session:', error);
    throw error;
  }
}

/**
 * セッションを更新
 * @param session - 更新対象のセッション
 * @param eventType - イベントタイプ
 * @param timestamp - イベント発生時刻
 */
export async function updateSession(
  session: ActiveSession,
  eventType: EventType,
  timestamp: string
): Promise<void> {
  const notion = getNotionClient();
  const eventTimestamp = formatEventTimestamp(timestamp);
  const eventInfo = EVENT_CONFIG[eventType];

  // プロパティの更新内容を構築
  const properties: any = {
    'Last Event Time': {
      date: {
        start: timestamp,
      },
    },
  };

  // イベントタイプごとの処理
  switch (eventType) {
    case 'break_start':
      properties.Status = {
        select: {
          name: '☕ 休憩中',
        },
      };
      break;

    case 'break_end':
      // 休憩時間を計算して累積
      const breakDuration = calculateMinutesDiff(
        session.lastEventTime,
        timestamp
      );
      properties.Status = {
        select: {
          name: '🔄 進行中',
        },
      };
      properties['Total Break (min)'] = {
        number: session.totalBreak + breakDuration,
      };
      break;

    case 'end':
      properties.Status = {
        select: {
          name: '✅ 完了',
        },
      };
      properties['End Time'] = {
        date: {
          start: timestamp,
        },
      };
      break;
  }

  try {
    // プロパティを更新
    await notion.pages.update({
      page_id: session.id,
      properties,
    });

    // ページコンテンツにイベントを追記
    await notion.blocks.children.append({
      block_id: session.id,
      children: [
        {
          object: 'block',
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content: `${eventTimestamp} ${eventInfo.emoji} ${eventInfo.label}`,
                },
              },
            ],
          },
        },
      ],
    });
  } catch (error) {
    console.error('Failed to update session:', error);
    throw error;
  }
}

/**
 * 状態遷移のバリデーション
 * @param currentStatus - 現在のステータス（nullの場合はセッションなし）
 * @param eventType - 実行しようとしているイベント
 * @throws バリデーションエラーの場合
 */
function validateStateTransition(
  currentStatus: SessionStatus | null,
  eventType: EventType
): void {
  switch (eventType) {
    case 'start':
      if (currentStatus !== null) {
        throw new Error('既に研究セッションが進行中です。先に終了してください。');
      }
      break;

    case 'break_start':
      if (currentStatus === null) {
        throw new Error(
          '進行中の研究セッションがありません。先に研究を開始してください。'
        );
      }
      if (currentStatus !== '🔄 進行中') {
        throw new Error('研究が進行中ではありません。');
      }
      break;

    case 'break_end':
      if (currentStatus === null) {
        throw new Error('進行中の研究セッションがありません。');
      }
      if (currentStatus !== '☕ 休憩中') {
        throw new Error('休憩中ではありません。先に休憩を開始してください。');
      }
      break;

    case 'end':
      if (currentStatus === null) {
        throw new Error('進行中の研究セッションがありません。');
      }
      if (currentStatus === '☕ 休憩中') {
        throw new Error('休憩中です。先に休憩を終了してください。');
      }
      break;
  }
}

/**
 * イベントを処理するメイン関数
 * @param eventType - イベントタイプ
 * @returns セッションIDとタイムスタンプ
 */
export async function handleEvent(
  eventType: EventType
): Promise<{ sessionId: string; timestamp: string }> {
  const timestamp = getCurrentTimestamp();
  const activeSession = await getActiveSession();

  // 状態遷移のバリデーション
  validateStateTransition(activeSession?.status || null, eventType);

  let sessionId: string;

  if (eventType === 'start') {
    // 新規セッション作成
    sessionId = await createSession(timestamp);
  } else {
    // 既存セッション更新
    if (!activeSession) {
      throw new Error('Active session not found');
    }
    await updateSession(activeSession, eventType, timestamp);
    sessionId = activeSession.id;
  }

  return { sessionId, timestamp };
}
