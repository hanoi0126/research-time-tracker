/**
 * イベントタイプの定義
 */
export type EventType = 'start' | 'break_start' | 'break_end' | 'end';

/**
 * セッションのステータス
 */
export type SessionStatus = '🔄 進行中' | '☕ 休憩中' | '✅ 完了';

/**
 * イベント情報
 */
export interface EventInfo {
  type: EventType;
  emoji: string;
  label: string;
}

/**
 * イベントタイプごとの設定
 */
export const EVENT_CONFIG: Record<EventType, EventInfo> = {
  start: {
    type: 'start',
    emoji: '🚀',
    label: '研究開始',
  },
  break_start: {
    type: 'break_start',
    emoji: '☕',
    label: '休憩開始',
  },
  break_end: {
    type: 'break_end',
    emoji: '💪',
    label: '休憩終了',
  },
  end: {
    type: 'end',
    emoji: '🏁',
    label: '研究終了',
  },
};

/**
 * APIレスポンスの型定義
 */
export interface ApiResponse {
  success: boolean;
  message?: string;
  sessionId?: string;
  timestamp?: string;
  error?: string;
}

/**
 * Notionページのプロパティ型定義
 */
export interface SessionProperties {
  Session: {
    title: Array<{
      text: {
        content: string;
      };
    }>;
  };
  Status: {
    select: {
      name: SessionStatus;
    };
  };
  'Start Time': {
    date: {
      start: string;
    };
  };
  'End Time'?: {
    date: {
      start: string;
    } | null;
  };
  'Total Break (min)': {
    number: number;
  };
  'Last Event Time': {
    date: {
      start: string;
    };
  };
}

/**
 * アクティブなセッション情報
 */
export interface ActiveSession {
  id: string;
  status: SessionStatus;
  lastEventTime: string;
  totalBreak: number;
}
