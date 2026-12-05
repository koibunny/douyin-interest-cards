export interface MemorySymbol {
  id: string
  emoji: string
  name: string
}

export interface MemoryGameConfig {
  pairCount: number
  columns: number
  rows: number
  symbols: MemorySymbol[]
  initialHint: string
  matchHint: string
  mismatchHint: string
  winTitle: string
  winCopy: string
  restartLabel: string
  movesLabel: string
  pairsLabel: string
  timeLabel: string
  bestLabel: string
  rules: string[]
}

export interface MemoryBestRecord {
  moves: number
  seconds: number
  updatedAt: number
}

export interface MemoryResultRecord {
  best: MemoryBestRecord | null
  last: MemoryBestRecord | null
}

export interface MemoryCard {
  uid: string
  symbolId: string
  emoji: string
  name: string
  state: "hidden" | "flipped" | "matched"
}

export const MEMORY_STORAGE_KEY = "dessert-memory-result-v1"

export function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[randomIndex]] = [next[randomIndex], next[index]]
  }
  return next
}

export function createDeck(game: MemoryGameConfig): MemoryCard[] {
  const pairs = shuffle(game.symbols).slice(0, game.pairCount)
  const cards = pairs.flatMap((symbol) => [
    { symbolId: symbol.id, emoji: symbol.emoji, name: symbol.name },
    { symbolId: symbol.id, emoji: symbol.emoji, name: symbol.name },
  ])
  return shuffle(cards).map((card, index) => ({
    uid: `${card.symbolId}-${index}`,
    symbolId: card.symbolId,
    emoji: card.emoji,
    name: card.name,
    state: "hidden" as const,
  }))
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

export function parseBestRecord(value: unknown): MemoryBestRecord | null {
  if (!value || typeof value !== "object") return null
  const record = value as Partial<MemoryBestRecord>
  if (
    typeof record.moves === "number" &&
    Number.isFinite(record.moves) &&
    typeof record.seconds === "number" &&
    Number.isFinite(record.seconds) &&
    typeof record.updatedAt === "number"
  ) {
    return {
      moves: record.moves,
      seconds: record.seconds,
      updatedAt: record.updatedAt,
    }
  }
  return null
}

export function parseResultRecord(raw: unknown): MemoryResultRecord | null {
  if (!raw || typeof raw !== "object") return null
  const record = raw as Partial<MemoryResultRecord>
  return {
    best: parseBestRecord(record.best),
    last: parseBestRecord(record.last),
  }
}
