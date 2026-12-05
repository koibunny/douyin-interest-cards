/**
 * 与 opencard/card-data/types.ts 保持同步（server 独立部署时随 CardDataModule 一起发布）。
 */

export interface NumberLevelConfig {
  level: number
  cardCount: number
  pairCount: number
  timeLimitSec: number
  columns: number
  rows: number
  openCardSupported: boolean
}

export interface NumberGameConfig {
  targetSum: number
  minValue: number
  maxValue: number
  openCardMaxLevel: number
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

export interface DyCardApiResponse {
  success: boolean
  data: string
  message?: string
}
