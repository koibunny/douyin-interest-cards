import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Image } from "@tarojs/components";
import Taro, { useDidShow, useDidHide, useShareAppMessage } from "@tarojs/taro";
import { Button } from "@open-dy/vibecoding-sdk-taro/ui/button";
import { CustomNavSpace } from "@/components/custom-nav-space";
import { GameGlyph } from "@/components/game-glyph";

import { Network } from "@/network";
import { createGameAudio, INITIAL_AUDIO_STATE, type AudioFacade } from "@/utils/game-audio";
import { AUDIO_ASSETS } from "@/utils/game-audio-assets";
import { createStartupTrace } from "@/utils/startup";
import {
  createEmptyProgress,
  createNumberDeck,
  readNumberSumProgress,
  NUMBER_SUM_STORAGE_KEY,
  type NumberCard,
  type NumberCardData,
  type NumberSumProgress,
} from "@/utils/number-game";

interface DyCardApiResponse {
  success: boolean;
  data: string;
  message?: string;
}

type Phase = "loading" | "error" | "ready";
type GameStatus = "playing" | "won" | "lost";

const GRID_COLUMN_CLASS: Record<number, string> = {
  2: "grid-cols-2",
  4: "grid-cols-4",
  5: "grid-cols-5",
};

const NUMBER_SIZE_CLASS: Record<number, string> = {
  4: "text-4xl",
  8: "text-3xl",
  10: "text-3xl",
  20: "text-2xl",
  30: "text-2xl",
  40: "text-xl",
  50: "text-xl",
  60: "text-xl",
  70: "text-lg",
  80: "text-lg",
  90: "text-lg",
  100: "text-base",
};

function getGridClass(columns: number): string {
  return GRID_COLUMN_CLASS[columns] ?? "grid-cols-5";
}

function getNumberSizeClass(cardCount: number): string {
  return NUMBER_SIZE_CLASS[cardCount] ?? "text-xl";
}

const GRID_GAP_CLASS: Record<number, string> = {
  4: "gap-2.5",
  8: "gap-2.5",
  10: "gap-2",
  20: "gap-2",
  30: "gap-2",
  40: "gap-1.5",
  50: "gap-1.5",
  60: "gap-1.5",
  70: "gap-1.5",
  80: "gap-1.5",
  90: "gap-1.5",
  100: "gap-1",
};

function getGridGapClass(cardCount: number): string {
  return GRID_GAP_CLASS[cardCount] ?? "gap-2";
}

export default function Index() {
  useShareAppMessage(() => ({
    title: "记忆力大考验",
    desc: "翻开数字牌，配对凑十",
    path: "/pages/index/index",
    imageUrl: "https://lf-aihub.douyinpic.com/obj/developer/card_7715290298368838419_ext/imagex-q75/d3312f7ce563.jpg",
  }));

  const [audioState, setAudioState] = useState(INITIAL_AUDIO_STATE);
  const audioRef = useRef<ReturnType<typeof createGameAudio> | null>(null);
  if (!audioRef.current) audioRef.current = createGameAudio(AUDIO_ASSETS, setAudioState);
  const audio = audioRef.current;
  const [phase, setPhase] = useState<Phase>("loading");
  const [cardData, setCardData] = useState<NumberCardData | null>(null);
  const [levelIndex, setLevelIndex] = useState(0);
  const [deck, setDeck] = useState<NumberCard[]>([]);
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [mismatchUids, setMismatchUids] = useState<string[]>([]);
  const [flips, setFlips] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [status, setStatus] = useState<GameStatus>("playing");
  const [progress, setProgress] = useState<NumberSumProgress>(createEmptyProgress());
  const [showRules, setShowRules] = useState(false);

  const lockRef = useRef(false);
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winSavedRef = useRef(false);
  const gameInitializedRef = useRef(false);
  const progressRef = useRef<NumberSumProgress>(createEmptyProgress());
  const mountedRef = useRef(true);
  const loadRunRef = useRef(0);
  const startupTraceRef = useRef<ReturnType<typeof createStartupTrace> | null>(null);
  if (!startupTraceRef.current) startupTraceRef.current = createStartupTrace("landing");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadRunRef.current += 1;
    };
  }, []);

  const game = cardData?.views.initial.game ?? null;
  const level = game?.levels[levelIndex] ?? null;
  const currentBest = level ? progress.best[String(level.level)] : undefined;

  const loadStoredProgress = useCallback(async (
    run: number,
    trace: ReturnType<typeof createStartupTrace>,
  ) => {
    try {
      const parsed = await readNumberSumProgress(Taro);
      if (!mountedRef.current || loadRunRef.current !== run) return;
      if (parsed) {
        progressRef.current = parsed;
        setProgress(parsed);
      }
      trace.mark("storage-ready");
    } catch (error) {
      if (!mountedRef.current || loadRunRef.current !== run) return;
      trace.mark("storage-failed");
      console.warn("[number-sum-landing] read storage failed", error);
    }
  }, []);

  const startLevel = useCallback((nextLevelIndex: number, data: NumberCardData) => {
    const nextGame = data.views.initial.game;
    const nextLevel = nextGame.levels[nextLevelIndex];
    if (!nextLevel) return;

    if (mismatchTimerRef.current) {
      clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    lockRef.current = false;
    winSavedRef.current = false;
    setLevelIndex(nextLevelIndex);
    setDeck(createNumberDeck(nextLevel, nextGame.targetSum));
    setFlippedUids([]);
    setMismatchUids([]);
    setFlips(0);
    setMatchedPairs(0);
    setTimeLeft(nextLevel.timeLimitSec);
    setStatus("playing");
  }, []);

  const loadCardData = useCallback(async (silent = false) => {
    const run = ++loadRunRef.current;
    const trace = run === 1 ? startupTraceRef.current! : createStartupTrace(silent ? "landing-refresh" : "landing-retry");
    trace.mark("bootstrap");
    if (!silent) setPhase("loading");
    const progressReady = silent ? null : loadStoredProgress(run, trace);
    try {
      const response = await Network.request({
        url: "/api/dy_card/data",
        method: "GET",
      });
      if (!mountedRef.current || loadRunRef.current !== run) return;
      trace.mark("data-ready", { source: "request" });
      const body = response?.data as DyCardApiResponse | undefined;
      if (!body?.success || typeof body.data !== "string") {
        throw new Error(body?.message || "卡片数据返回异常");
      }
      const parsed = JSON.parse(body.data) as NumberCardData;
      if (!parsed.views?.initial?.game?.levels?.length) {
        throw new Error("卡片游戏配置缺失");
      }
      setCardData(parsed);
      if (!gameInitializedRef.current) {
        startLevel(0, parsed);
        gameInitializedRef.current = true;
      }
      if (progressReady) await progressReady;
      else await loadStoredProgress(run, trace);
      if (!mountedRef.current || loadRunRef.current !== run) return;
      setPhase("ready");
      trace.mark("ready-state");
    } catch (error) {
      if (!mountedRef.current || loadRunRef.current !== run) return;
      loadRunRef.current += 1;
      trace.mark("data-failed");
      console.error("[number-sum-landing] load card data failed", error);
      setPhase("error");
    }
  }, [loadStoredProgress, startLevel]);

  useEffect(() => {
    audio.connect({
      createInnerAudioContext: () => Taro.createInnerAudioContext() as unknown as ReturnType<AudioFacade['createInnerAudioContext']>,
      getStorageSync: key => Taro.getStorageSync(key),
      setStorageSync: (key, value) => Taro.setStorageSync(key, value),
    });
    return () => audio.dispose();
  }, [audio]);
  useDidHide(() => audio.setVisible(false));
  useDidShow(() => {
    audio.setVisible(true);
    void loadCardData(gameInitializedRef.current);
  });

  useEffect(() => {
    if (phase !== "ready" || status !== "playing" || showRules) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, status, levelIndex, showRules]);

  useEffect(() => {
    if (phase === "ready" && status === "playing" && timeLeft === 0) {
      audio.cue("timeout");
      setStatus("lost");
      setFlippedUids([]);
      setMismatchUids([]);
      lockRef.current = false;
      if (mismatchTimerRef.current) {
        clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = null;
      }
    }
  }, [timeLeft, status, phase, audio]);

  useEffect(() => {
    return () => {
      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (status !== "won" || !game || !level || winSavedRef.current) return;
    winSavedRef.current = true;

    const usedSeconds = Math.max(0, level.timeLimitSec - timeLeft);
    const completedResult = {
      level: level.level,
      flips,
      usedSeconds,
      completedAt: Date.now(),
    };
    const previous = progressRef.current;
    const bestKey = String(level.level);
    const previousBest = previous.best[bestKey];
    const nextBest = !previousBest
      || flips < previousBest.flips
      || (flips === previousBest.flips && usedSeconds < previousBest.usedSeconds)
      ? { flips, usedSeconds, updatedAt: completedResult.completedAt }
      : previousBest;
    const nextProgress: NumberSumProgress = {
      version: 2,
      maxLevel: Math.max(previous.maxLevel, level.level),
      last: completedResult,
      best: {
        ...previous.best,
        [bestKey]: nextBest,
      },
    };

    progressRef.current = nextProgress;
    setProgress(nextProgress);
    Taro.setStorage({
      key: NUMBER_SUM_STORAGE_KEY,
      data: nextProgress,
    }).catch((error) => {
      console.warn("[number-sum-landing] save storage failed", error);
    });
  }, [status, game, level, timeLeft, flips]);

  const handleCardClick = useCallback((card: NumberCard) => {
    if (phase !== "ready" || status !== "playing" || !level || lockRef.current || card.state !== "hidden") return;
    if (flippedUids.length >= 2) return;
    audio.begin();
    audio.cue("flip");

    const nextFlippedUids = [...flippedUids, card.uid];
    setDeck((current) => current.map((item) => (item.uid === card.uid ? { ...item, state: "flipped" } : item)));
    setFlippedUids(nextFlippedUids);

    if (nextFlippedUids.length === 1) return;

    const firstCard = deck.find((item) => item.uid === nextFlippedUids[0]);
    if (!firstCard) return;

    lockRef.current = true;
    const nextFlips = flips + 1;
    setFlips(nextFlips);

    if (firstCard.value + card.value === game?.targetSum) {
      const nextMatchedPairs = matchedPairs + 1;
      if (nextMatchedPairs < level.pairCount) audio.cue("match");
      mismatchTimerRef.current = setTimeout(() => {
        mismatchTimerRef.current = null;
        setDeck((current) => current.map((item) => (
          nextFlippedUids.includes(item.uid) ? { ...item, state: "matched" } : item
        )));
        setFlippedUids([]);
        lockRef.current = false;
        setMatchedPairs(nextMatchedPairs);
        if (nextMatchedPairs === level.pairCount) {
          audio.cue("win");
          setStatus("won");
        }
      }, 380);
      return;
    }

    audio.cue("mismatch");
    setMismatchUids(nextFlippedUids);
    mismatchTimerRef.current = setTimeout(() => {
      setDeck((current) => current.map((item) => (
        nextFlippedUids.includes(item.uid) ? { ...item, state: "hidden" } : item
      )));
      setFlippedUids([]);
      setMismatchUids([]);
      lockRef.current = false;
      mismatchTimerRef.current = null;
    }, 760);
  }, [phase, status, level, game, flippedUids, deck, flips, matchedPairs, audio]);

  const handleNextLevel = useCallback(() => {
    audio.begin();
    audio.cue("flip");
    if (!cardData || !game || levelIndex >= game.levels.length - 1) return;
    startLevel(levelIndex + 1, cardData);
  }, [cardData, game, levelIndex, startLevel, audio]);

  const handleRetryLevel = useCallback(() => {
    audio.begin();
    audio.cue("flip");
    if (!cardData) return;
    startLevel(levelIndex, cardData);
  }, [cardData, levelIndex, startLevel, audio]);

  const handleRestart = useCallback(() => {
    audio.begin();
    audio.cue("flip");
    if (!cardData) return;
    startLevel(0, cardData);
  }, [cardData, startLevel, audio]);

  const isFinalLevel = Boolean(game && level && level.level === game.maxLevel);
  const resultTitle = status === "lost"
    ? game?.timeoutTitle ?? "时间到"
    : isFinalLevel
      ? game?.finalWinTitle ?? "全部通关"
      : game?.winTitle ?? "本关完成";
  const resultCopy = status === "lost"
    ? game?.timeoutCopy ?? "本关限时结束。"
    : isFinalLevel
      ? game?.finalWinCopy ?? "你已完成全部关卡。"
      : game?.winCopy ?? "继续挑战下一关。";

  return (
    <View className="aurora-root aurora-game flex h-screen flex-col overflow-hidden px-6 text-white" style={{ height: "100dvh" }}>
      <Image className="aurora-scenery" src="https://lf-aihub.douyinpic.com/obj/developer/card_7715290298368838419_ext/imagex-q75/0c34bb21b0a9.png" mode="aspectFill" onError={(error) => console.warn("[number-sum] background image failed", error)} />
      <CustomNavSpace />
      <View className="game-heading relative flex flex-shrink-0 flex-col items-center">
        <Button className={`audio-music-button flex flex-col items-center justify-center ${audioState.musicPlaying ? "music-is-playing" : ""}`} onClick={() => audio.toggleMusic()} ariaLabel={audioState.musicPlaying ? "暂停音乐" : "播放音乐"}>
          <Text className="audio-note block text-xl">♫</Text>
          <Text className="audio-label block text-xs">{audioState.musicError ? "重试" : audioState.musicPending ? "加载" : audioState.musicPlaying ? "暂停" : audioState.musicEnabled ? "播放" : "静音"}</Text>
        </Button>
        <Image className="game-title-art" src="https://lf-aihub.douyinpic.com/obj/developer/card_7715290298368838419_ext/imagex-q75/832e90b84606.png" mode="aspectFit" ariaLabel="数字凑十翻牌" onError={(error) => console.warn("[number-sum] title image failed", error)} />
        <View className="game-rule-line flex w-full flex-row items-center justify-center">
          <Text className="rule-diamond text-xs">✦</Text><Text className="game-tagline text-xs">翻开数字卡片，找出相加等于10的配对！</Text><Text className="rule-diamond text-xs">✦</Text>
        </View>
      </View>
      {phase === "loading" ? <View className="glass-panel game-loading relative mt-6 flex items-center justify-center rounded-2xl p-8"><Text className="text-sm text-white/85">正在加载数字牌局…</Text></View> : null}
      {phase === "error" ? (
        <View className="glass-panel relative mt-6 flex flex-col items-center gap-4 rounded-2xl p-6">
          <Text className="text-center text-sm leading-6 text-white/85">卡片数据加载失败，请检查网络后重试。</Text>
          <Button onClick={() => loadCardData()} className="aurora-btn w-full">重新加载</Button>
        </View>
      ) : null}
      {phase === "ready" && game && level ? (
        <>
          <View className="game-toolbar relative flex flex-shrink-0 flex-row items-center gap-3">
            <View className="glass-panel record-card flex min-w-0 flex-1 flex-row items-center">
              <GameGlyph kind="trophy" />
              <View className="min-w-0 flex-1"><Text className="record-label block text-xs">最高成绩</Text><Text className={`record-value block truncate ${currentBest ? "has-record text-sm" : "text-lg"}`}>{currentBest ? `${currentBest.flips}次 · ${currentBest.usedSeconds}秒` : "暂无记录"}</Text></View>
            </View>
            <Button onClick={() => setShowRules(true)} className="aurora-btn rules-button text-lg flex flex-shrink-0 flex-row items-center justify-center gap-2"><GameGlyph kind="book" /><Text>玩法</Text></Button>
          </View>
          <View className="game-stat-row relative grid flex-shrink-0 grid-cols-4 gap-2">
            {[
              { kind: "calendar" as const, value: `${level.level}/${game.maxLevel}`, label: game.levelLabel },
              { kind: "timer" as const, value: timeLeft, label: "剩余秒数" },
              { kind: "heart" as const, value: `${matchedPairs}/${level.pairCount}`, label: game.pairsLabel },
              { kind: "cards" as const, value: flips, label: game.flipsLabel },
            ].map((stat) => <View key={stat.kind} className="glass-panel game-stat flex flex-col items-center justify-center text-center"><GameGlyph kind={stat.kind} /><Text className={`game-stat-number text-2xl block ${stat.kind === "timer" && timeLeft <= 10 && status === "playing" ? "time-warning" : ""}`}>{stat.value}</Text><Text className="game-stat-label text-xs block whitespace-nowrap">{stat.label}</Text></View>)}
          </View>
          {status !== "playing" ? (
            <View className="game-play-region relative flex min-h-0 flex-1 flex-col overflow-y-auto">
              <View className={`glass-panel-strong result-panel m-auto w-full rounded-3xl p-5 ${status === "lost" ? "result-lost" : "result-won"}`}>
                <Text className="result-emblem text-4xl block text-center">{status === "lost" ? "✧" : "✦"}</Text>
                <Text className="block text-center text-xl font-bold leading-7 text-white">{resultTitle}</Text><Text className="mt-2 block text-center text-sm leading-5 text-white/80">{resultCopy}</Text>
                <View className="mt-4 flex flex-row gap-2">
                  {[
                    { value: flips, label: game.flipsLabel },
                    { value: `${level.timeLimitSec - timeLeft}秒`, label: "用时" },
                    { value: `${matchedPairs}/${level.pairCount}`, label: game.pairsLabel },
                  ].map((stat) => <View key={stat.label} className="flex flex-1 flex-col items-center rounded-2xl bg-white/10 py-3"><Text className="block text-lg font-bold text-white">{stat.value}</Text><Text className="mt-1 block text-xs text-white/75">{stat.label}</Text></View>)}
                </View>
                {status === "won" && currentBest ? <Text className="result-best mt-3 block text-center text-xs">{`本关最佳 ${currentBest.flips}次翻牌 · ${currentBest.usedSeconds}秒`}</Text> : null}
                <Button onClick={status === "lost" ? handleRetryLevel : isFinalLevel ? handleRestart : handleNextLevel} className="aurora-btn result-action text-base mt-5 w-full">{status === "lost" ? game.retryLabel : isFinalLevel ? game.restartLabel : game.nextLabel}</Button>
              </View>
            </View>
          ) : (
            <View className="game-play-region relative min-h-0 flex-1 overflow-y-auto">
              <View className={`game-board grid ${getGridClass(level.columns)} ${getGridGapClass(level.cardCount)} ${level.cardCount === 4 ? "board-four" : "board-many"}`}>
                {deck.map((card, cardIndex) => (
                  <View key={card.uid} className={`game-tile relative aspect-square ${card.state === "matched" ? "tile-matched" : ""} ${mismatchUids.includes(card.uid) ? "tile-mismatch" : ""} ${card.state !== "hidden" ? "tile-revealed" : ""} tile-tone-${cardIndex % 2 === 0 ? "violet" : "cyan"}`} onClick={() => handleCardClick(card)} ariaLabel={card.state === "hidden" ? "未翻开的数字牌" : `数字牌 ${card.value}`}>
                    <View className={`crystal-surface ${card.state === "hidden" ? "crystal-back" : `crystal-front crystal-${card.value <= 5 ? "lilac" : "rose"}`} flex h-full w-full items-center justify-center`}>
                      <Text className={`tile-symbol ${level.cardCount === 4 ? "text-7xl" : getNumberSizeClass(level.cardCount)} font-bold leading-none text-white`}>{card.state === "hidden" ? "?" : card.value}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
          {status === "playing" ? <View className="game-footer relative flex flex-shrink-0 justify-center"><Button onClick={handleRetryLevel} className="aurora-btn restart-button text-2xl flex flex-row items-center justify-center gap-2"><GameGlyph kind="restart" /><Text>重开本关</Text></Button></View> : <View className="game-footer result-footer relative flex-shrink-0" />}
        </>
      ) : null}
      {showRules && game ? (
        <View className="rules-overlay fixed inset-0 z-50 flex items-center justify-center px-6" onClick={() => setShowRules(false)}>
          <View className="glass-panel-strong rules-panel w-full max-w-sm rounded-3xl p-6" onClick={(event) => event.stopPropagation()}>
            <View className="flex flex-row items-center justify-center gap-2"><GameGlyph kind="book" /><Text className="text-xl font-bold text-white">玩法说明</Text></View>
            <View className="audio-settings mt-4 grid grid-cols-2 gap-2">
              <Button className="audio-setting-button text-sm" onClick={() => audio.toggleMusic()}>{audioState.musicPlaying ? "音乐：暂停" : "音乐：播放"}</Button>
              <Button className="audio-setting-button text-sm" onClick={() => audio.toggleEffects()}>{audioState.effectsEnabled ? "音效：开" : "音效：关"}</Button>
            </View>
            {audioState.musicError || audioState.effectsError ? <Button className="audio-retry mt-2 text-xs" onClick={() => audio.retry()}>声音加载失败 · 点击重试</Button> : null}
            <View className="mt-5 flex max-h-72 flex-col gap-3 overflow-y-auto">{game.rules.map((rule) => <View key={rule} className="flex flex-row items-start gap-2"><Text className="rule-bullet text-xs">✦</Text><Text className="flex-1 text-sm leading-6 text-white/90">{rule}</Text></View>)}</View>
            <Button onClick={() => setShowRules(false)} className="aurora-btn result-action text-base mt-6 w-full">我知道了</Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
