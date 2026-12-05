export type SoundCue = 'flip' | 'match' | 'mismatch' | 'win' | 'timeout';
export type AudioAssets = Record<SoundCue | 'music', string>;
interface Player {
  src: string; loop: boolean; volume: number; autoplay: boolean; obeyMuteSwitch: boolean;
  play(): void; pause(): void; stop(): void; destroy(): void;
  onPlay(callback: () => void): void;
  onPause(callback: () => void): void;
  onStop(callback: () => void): void;
  onEnded(callback: () => void): void;
  onError(callback: (error: unknown) => void): void;
}
export interface AudioFacade {
  createInnerAudioContext(): Player;
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: unknown): void;
}
export interface AudioState {
  musicEnabled: boolean; effectsEnabled: boolean;
  musicPlaying: boolean; musicPending: boolean; musicError: boolean; effectsError: boolean;
}
export const INITIAL_AUDIO_STATE: AudioState = {
  musicEnabled: true, effectsEnabled: true,
  musicPlaying: false, musicPending: false, musicError: false, effectsError: false,
};
const STORAGE_KEY = 'number-sum-audio-v1';

/** Per-page ownership. Real playback events determine the visible playing state. */
export function createGameAudio(assets: AudioAssets, changed: (state: AudioState) => void) {
  let facade: AudioFacade | null = null;
  const state = { ...INITIAL_AUDIO_STATE };
  let started = false, visible = true, disposed = false;
  const players = new Map<keyof AudioAssets, Player>();
  const failedKinds = new Set<keyof AudioAssets>();
  const emit = () => { if (!disposed) changed({ ...state }); };
  const fail = (kind: keyof AudioAssets, error: unknown) => {
    if (disposed) return;
    failedKinds.add(kind);
    if (kind === 'music') { state.musicPlaying = false; state.musicPending = false; state.musicError = true; }
    else state.effectsError = true;
    console.error('[number-audio] playback failed', { kind, src: assets[kind], error });
    emit();
  };
  const safely = (kind: keyof AudioAssets, action: () => void) => {
    try { action(); } catch (error) { fail(kind, error); }
  };
  const player = (kind: keyof AudioAssets) => {
    if (!facade || disposed) return undefined;
    const existing = players.get(kind);
    if (existing) return existing;
    try {
      const item = facade.createInnerAudioContext();
      item.autoplay = false;
      item.loop = kind === 'music';
      item.volume = kind === 'music' ? .22 : .55;
      item.obeyMuteSwitch = true;
      players.set(kind, item);
      item.onPlay(() => {
        if (disposed || players.get(kind) !== item) return;
        if (!visible || (kind === 'music' ? !state.musicEnabled : !state.effectsEnabled)) {
          safely(kind, () => item.pause()); return;
        }
        failedKinds.delete(kind);
        console.log('[number-audio] playing', kind);
        if (kind === 'music') {
          state.musicPlaying = true; state.musicPending = false; state.musicError = false; emit();
        }
      });
      const paused = () => {
        if (disposed || players.get(kind) !== item || kind !== 'music') return;
        state.musicPlaying = false; state.musicPending = false; emit();
      };
      item.onPause(paused); item.onStop(paused); item.onEnded(paused);
      item.onError(error => { if (players.get(kind) === item) fail(kind, error); });
      item.src = assets[kind];
      return item;
    } catch (error) { fail(kind, error); return undefined; }
  };
  const stopEffects = () => {
    for (const [kind, item] of players) if (kind !== 'music') safely(kind, () => item.stop());
  };
  const reconcile = () => {
    if (disposed) return;
    if (started && visible && state.musicEnabled && !state.musicError) {
      if (!state.musicPlaying && !state.musicPending) {
        const item = player('music');
        if (item) { state.musicPending = true; emit(); safely('music', () => item.play()); }
      }
    } else {
      const item = players.get('music');
      if (item && (state.musicPlaying || state.musicPending)) safely('music', () => item.pause());
    }
  };
  const persist = () => {
    try { facade?.setStorageSync(STORAGE_KEY, { musicEnabled: state.musicEnabled, effectsEnabled: state.effectsEnabled }); }
    catch (error) { console.warn('[number-audio] save preferences failed', error); }
  };
  const retry = () => {
    for (const kind of failedKinds) {
      const item = players.get(kind);
      if (item) safely(kind, () => item.destroy());
      players.delete(kind);
    }
    failedKinds.clear(); state.musicError = false; state.effectsError = false; state.musicPending = false;
    started = true; reconcile(); emit();
  };
  return {
    connect(value: AudioFacade) {
      if (disposed || facade) return;
      facade = value;
      try {
        const saved = value.getStorageSync(STORAGE_KEY) as Partial<AudioState> | null;
        if (typeof saved?.musicEnabled === 'boolean') state.musicEnabled = saved.musicEnabled;
        if (typeof saved?.effectsEnabled === 'boolean') state.effectsEnabled = saved.effectsEnabled;
      } catch (error) { console.warn('[number-audio] no saved preferences; using defaults', error); }
      emit(); reconcile();
    },
    begin() { if (disposed) return; started = true; reconcile(); },
    cue(kind: SoundCue) {
      if (disposed || !started || !visible || !state.effectsEnabled) return;
      const item = player(kind);
      if (item) safely(kind, () => { item.stop(); item.play(); });
    },
    toggleMusic() {
      if (disposed) return;
      if (state.musicError && state.musicEnabled) { retry(); return; }
      if (!started && state.musicEnabled) started = true;
      else { state.musicEnabled = !state.musicEnabled; started = true; }
      persist(); reconcile(); emit();
    },
    toggleEffects() {
      if (disposed) return;
      state.effectsEnabled = !state.effectsEnabled;
      if (!state.effectsEnabled) stopEffects();
      persist(); emit();
    },
    setVisible(value: boolean) {
      if (disposed) return;
      visible = value; if (!value) stopEffects(); reconcile();
    },
    retry,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const item of players.values()) {
        try { item.destroy(); } catch (error) { console.warn('[number-audio] release failed', error); }
      }
      players.clear(); facade = null;
    },
  };
}
