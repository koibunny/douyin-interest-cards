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

export interface NumberCardData {
  contractVersion: string
  displayMode: 'initial' | 'playing' | 'result'
  views: {
    initial: NumberViewPayload
    playing: NumberViewPayload
    result: NumberViewPayload
  }
}

export interface NumberCard {
  uid: string
  value: number
  state: 'hidden' | 'flipped' | 'matched'
}

export interface NumberLevelResult {
  level: number
  flips: number
  usedSeconds: number
  completedAt: number
}

export interface NumberLevelBest {
  flips: number
  usedSeconds: number
  updatedAt: number
}

export interface NumberSumProgress {
  version: 2
  maxLevel: number
  last: NumberLevelResult | null
  best: Record<string, NumberLevelBest>
}

export const NUMBER_SUM_STORAGE_KEY = 'number-sum-memory-v2'

export function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[randomIndex]] = [next[randomIndex], next[index]]
  }
  return next
}

export function createNumberDeck(level: NumberLevelConfig, targetSum = 10): NumberCard[] {
  const values: number[] = []
  for (let pairIndex = 0; pairIndex < level.pairCount; pairIndex += 1) {
    const pairType = pairIndex % 5
    const firstValue = pairType + 1
    const secondValue = targetSum - firstValue
    values.push(firstValue, secondValue)
  }

  return shuffle(values).map((value, index) => ({
    uid: `level-${level.level}-card-${index}-${value}`,
    value,
    state: 'hidden' as const,
  }))
}

export function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function isMissingStorageError(error: unknown): boolean {
  const failure = error as { errNo?: number; errMsg?: string } | null
  if (failure?.errNo === 100401) return true
  return typeof failure?.errMsg === 'string' && failure.errMsg.includes('data not found')
}

/** A first visit has no score yet; do not call getStorage for a missing key. */
export async function readNumberSumProgress(taro: {
  getStorageInfo(): Promise<unknown>
  getStorage(options: { key: string }): Promise<{ data: unknown }>
}): Promise<NumberSumProgress | null> {
  const info = await taro.getStorageInfo()
  if (!info || typeof info !== 'object' || !('keys' in info) || !Array.isArray(info.keys)) {
    throw new Error('getStorageInfo returned an invalid key list')
  }
  if (!info.keys.includes(NUMBER_SUM_STORAGE_KEY)) return null

  try {
    const result = await taro.getStorage({ key: NUMBER_SUM_STORAGE_KEY })
    return parseNumberSumProgress(result.data)
  } catch (error) {
    // The cache may have been removed between listing its keys and reading it.
    if (isMissingStorageError(error)) return null
    throw error
  }
}

function isLevelResult(value: unknown): value is NumberLevelResult {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<NumberLevelResult>
  return typeof record.level === 'number'
    && Number.isInteger(record.level)
    && typeof record.flips === 'number'
    && Number.isFinite(record.flips)
    && typeof record.usedSeconds === 'number'
    && Number.isFinite(record.usedSeconds)
    && typeof record.completedAt === 'number'
}

function isLevelBest(value: unknown): value is NumberLevelBest {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<NumberLevelBest>
  return typeof record.flips === 'number'
    && Number.isFinite(record.flips)
    && typeof record.usedSeconds === 'number'
    && Number.isFinite(record.usedSeconds)
    && typeof record.updatedAt === 'number'
}

export function parseNumberSumProgress(raw: unknown): NumberSumProgress | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Partial<NumberSumProgress>
  if (record.version !== 2 || typeof record.maxLevel !== 'number') return null

  const best: Record<string, NumberLevelBest> = {}
  if (record.best && typeof record.best === 'object') {
    Object.entries(record.best).forEach(([key, value]) => {
      if (isLevelBest(value)) best[key] = value
    })
  }

  return {
    version: 2,
    maxLevel: record.maxLevel,
    last: isLevelResult(record.last) ? record.last : null,
    best,
  }
}

export function createEmptyProgress(): NumberSumProgress {
  return {
    version: 2,
    maxLevel: 0,
    last: null,
    best: {},
  }
}
