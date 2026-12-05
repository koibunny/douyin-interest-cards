/**
 * CardData 类型定义（SSOT）。
 * 扩展业务时改本文件，并同步 server/src/card-data/card-data.types.ts 与 buildCardData() 返回值。
 * `@/services/card-data` 会 re-export 本文件全部类型；业务类型写在这里即可从服务层导入。
 */

export interface NumberLevelConfig {
  /** 从 1 开始的关卡序号 */
  level: number
  /** 本关牌数，必须为偶数 */
  cardCount: number
  /** 本关配对数 */
  pairCount: number
  /** 本关限时秒数 */
  timeLimitSec: number
  /** 牌阵列数 */
  columns: number
  /** 牌阵行数 */
  rows: number
  /** 是否在固定高度的 OpenCard 卡面内可玩 */
  openCardSupported: boolean
}

export interface NumberGameConfig {
  /** 配对目标和 */
  targetSum: number
  /** 牌面最小数字 */
  minValue: number
  /** 牌面最大数字 */
  maxValue: number
  /** OpenCard 卡面承载的最大关卡 */
  openCardMaxLevel: number
  /** 完整落地页最大关卡 */
  maxLevel: number
  levels: NumberLevelConfig[]
  initialHint: string
  matchHint: string
  mismatchHint: string
  timeoutTitle: string
  timeoutCopy: string
  winTitle: string
  winCopy: string
  finalWinTitle: string
  finalWinCopy: string
  openCardFinalWinTitle: string
  openCardFinalWinCopy: string
  nextLabel: string
  retryLabel: string
  restartLabel: string
  startLabel: string
  levelLabel: string
  timeLabel: string
  pairsLabel: string
  flipsLabel: string
  bestLabel: string
  rules: string[]
}

export interface NumberViewPayload {
  title: string
  subtitle: string
  ctaLabel: string
  game: NumberGameConfig
}

export interface CardDataViews {
  initial: NumberViewPayload
  playing: NumberViewPayload
  result: NumberViewPayload
}

export interface CardData {
  contractVersion: string
  displayMode: 'initial' | 'playing' | 'result'
  views: CardDataViews
  userState?: {
    hasExpanded?: boolean
  }
  meta?: {
    source?: string
  }
}

/** 平台 dy_card/data 外层响应壳（固定） */
export interface DyCardApiResponse {
  success: boolean
  data: string
  message?: string
}
