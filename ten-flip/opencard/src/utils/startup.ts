type DataSource = 'injected' | 'request'

/** One startup result; a late valid host payload can satisfy a pending fallback read. */
export function createInitialDataGate<T>(
  request: () => Promise<T | null>,
  options: { allowInjected?: boolean; onResolve?: (source: DataSource) => void } = {},
) {
  let settled = false
  let started = false
  let resolveReady!: (value: T | null) => void
  const ready = new Promise<T | null>((resolve) => { resolveReady = resolve })
  const settle = (value: T | null, source: DataSource) => {
    if (settled) return false
    settled = true
    options.onResolve?.(source)
    resolveReady(value)
    return true
  }
  return {
    offer(value: T | null) {
      if (options.allowInjected === false || value === null) return false
      return settle(value, 'injected')
    },
    start() {
      if (!started && !settled) {
        started = true
        void Promise.resolve().then(request).then(
          value => settle(value, 'request'),
          () => settle(null, 'request'),
        )
      }
      return ready
    },
    cancel() {
      if (settled) return
      settled = true
      resolveReady(null)
    },
  }
}

/** Bounded application-stage timings; these are not host launch or paint measurements. */
export function createStartupTrace(surface: string) {
  const startedAt = Date.now()
  const stages = new Set<string>()
  return {
    mark(stage: string, detail: Record<string, string | number> = {}) {
      if (stages.has(stage)) return
      stages.add(stage)
      console.info('[number-startup] ' + JSON.stringify({
        surface, stage, elapsedMs: Math.max(0, Date.now() - startedAt), ...detail,
      }))
    },
  }
}
