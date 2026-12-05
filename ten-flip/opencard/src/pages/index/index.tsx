import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text } from "@tarojs/components";
import { useLoad, useCardTaro, useDidShow, useDidHide } from "@tarojs/taro";
import {
  extractOpenCardLoadData,
  resolveCardData,
  fetchCardData,
  type CardData,
  type OpenCardLoadData,
} from "@/services/card-data";
import {
  createEmptyProgress,
  createNumberDeck,
  isMissingStorageError,
  parseNumberSumProgress,
  NUMBER_SUM_STORAGE_KEY,
  type NumberCard,
  type NumberSumProgress,
} from "@/utils/number-game";
import { GameGlyph } from "@/components/game-glyph";
import { createGameAudio, INITIAL_AUDIO_STATE, type AudioFacade } from "@/utils/game-audio";
import { AUDIO_ASSETS } from "@/utils/game-audio-assets";
import "./index.css";

type Phase = "loading" | "error" | "ready";
type GameStatus = "playing" | "won" | "lost";

export default function IndexPage() {
  const [audioState, setAudioState] = useState(INITIAL_AUDIO_STATE);
  const audioRef = useRef<ReturnType<typeof createGameAudio> | null>(null);
  if (!audioRef.current) audioRef.current = createGameAudio(AUDIO_ASSETS, setAudioState);
  const audio = audioRef.current;
  const taroRef = useRef<openCardTaro>();
  const mountedRef = useRef(true);
  const bootstrappedRef = useRef(false);
  const loadDataRef = useRef<OpenCardLoadData>();
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockRef = useRef(false);
  const winSavedRef = useRef(false);
  const progressRef = useRef<NumberSumProgress>(createEmptyProgress());

  const [phase, setPhase] = useState<Phase>("loading");
  const [cardData, setCardData] = useState<CardData | null>(null);
  const [levelIndex, setLevelIndex] = useState(0);
  const [deck, setDeck] = useState<NumberCard[]>([]);
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [mismatchUids, setMismatchUids] = useState<string[]>([]);
  const [flips, setFlips] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [status, setStatus] = useState<GameStatus>("playing");
  const [progress, setProgress] = useState<NumberSumProgress>(createEmptyProgress());

  const game = cardData?.views.initial.game ?? null;
  const level = game?.levels[levelIndex] ?? null;

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (mismatchTimerRef.current) clearTimeout(mismatchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== "ready" || status !== "playing") return undefined;
    const timer = setInterval(() => {
      setTimeLeft((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, status, levelIndex]);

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

  const restoreProgress = useCallback(async (taro: openCardTaro) => {
    try {
      const result = await taro.getStorage({ key: NUMBER_SUM_STORAGE_KEY });
      const parsed = parseNumberSumProgress(result.data);
      if (parsed) {
        progressRef.current = parsed;
        setProgress(parsed);
      }
    } catch (error) {
      if (!isMissingStorageError(error)) {
        console.warn("[number-sum-card] read storage failed", error);
      }
    }
  }, []);

  const startLevel = useCallback((nextLevelIndex: number, data: CardData) => {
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

  const bootstrapCardData = useCallback(async () => {
    const taro = taroRef.current;
    if (!taro) return;

    setPhase("loading");
    const data = await resolveCardData(taro, loadDataRef.current);
    if (!mountedRef.current) return;

    if (!data) {
      setPhase("error");
      return;
    }

    setCardData(data);
    startLevel(0, data);
    await restoreProgress(taro);
    if (!mountedRef.current) return;
    setPhase("ready");
  }, [restoreProgress, startLevel]);

  const retryCardData = useCallback(async () => {
    const taro = taroRef.current;
    if (!taro) return;

    setPhase("loading");
    const data = await fetchCardData(taro);
    if (!mountedRef.current) return;

    if (!data) {
      setPhase("error");
      return;
    }

    setCardData(data);
    startLevel(0, data);
    await restoreProgress(taro);
    if (!mountedRef.current) return;
    setPhase("ready");
  }, [restoreProgress, startLevel]);

  const tryBootstrapCardData = useCallback(() => {
    if (bootstrappedRef.current || !taroRef.current) return;
    bootstrappedRef.current = true;
    void bootstrapCardData();
  }, [bootstrapCardData]);

  useDidShow(() => audio.setVisible(true));
  useDidHide(() => audio.setVisible(false));
  useEffect(() => () => audio.dispose(), [audio]);
  useLoad((...args: unknown[]) => {
    const query = args[0] as Record<string, unknown> | undefined;
    const data = args[1] as OpenCardLoadData | undefined;
    loadDataRef.current = extractOpenCardLoadData(query, data);
    tryBootstrapCardData();
  });

  useCardTaro((taro) => {
    taroRef.current = taro;
    audio.connect({
      createInnerAudioContext: () => taro.createInnerAudioContext() as unknown as ReturnType<AudioFacade['createInnerAudioContext']>,
      getStorageSync: key => taro.getStorageSync(key),
      setStorageSync: (key, value) => taro.setStorageSync(key, value),
    });
    tryBootstrapCardData();
  });

  useEffect(() => {
    if (status !== "won" || !cardData || !level || !taroRef.current || winSavedRef.current) return;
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
    taroRef.current.setStorage({
      key: NUMBER_SUM_STORAGE_KEY,
      data: nextProgress,
    }).catch((error) => {
      console.warn("[number-sum-card] save storage failed", error);
    });
  }, [status, cardData, level, timeLeft, flips]);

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

  const handleFooterAction = useCallback(() => {
    audio.begin();
    audio.cue("flip");
    if (!cardData) return;
    if (status === "lost") {
      startLevel(levelIndex, cardData);
      return;
    }
    if (status === "won" && game && levelIndex < game.openCardMaxLevel - 1) {
      startLevel(levelIndex + 1, cardData);
      return;
    }
    startLevel(0, cardData);
  }, [cardData, status, levelIndex, game, startLevel, audio]);

  const footerLabel = status === "lost"
    ? game?.retryLabel ?? "重试本关"
    : status === "won" && levelIndex < (game?.openCardMaxLevel ?? 1) - 1
      ? game?.nextLabel ?? "下一关"
      : game?.restartLabel ?? "重新开始";

  const currentBest = level ? progress.best[String(level.level)] : undefined;
  const isFinalCardLevel = status === "won" && levelIndex === (game?.openCardMaxLevel ?? 1) - 1;
  const resultTitle = status === "lost"
    ? game?.timeoutTitle ?? "时间到"
    : isFinalCardLevel
      ? game?.openCardFinalWinTitle ?? "卡面试玩完成"
      : game?.winTitle ?? "本关完成";
  const resultCopy = status === "lost"
    ? game?.timeoutCopy ?? "本关限时结束。"
    : isFinalCardLevel
      ? game?.openCardFinalWinCopy ?? "前 3 关已完成，完整 12 关请进入落地页挑战。"
      : game?.winCopy ?? "继续挑战下一关。";

  return (
    <View className="widget-root sum-card-root">
      {phase === "ready" && game && level ? (
        <View className="widget-header sum-header">
          <View className="sum-stats">
            <View className="sum-stat">
              <GameGlyph kind="calendar" /><Text className="sum-stat-value">{`${level.level}/${game.maxLevel}`}</Text>
              <Text className="sum-stat-label">{game.levelLabel}</Text>
            </View>
            <View className="sum-stat">
              <GameGlyph kind="timer" /><Text className={`sum-stat-value ${timeLeft <= 10 && status === "playing" ? "is-warning" : ""}`}>
                {timeLeft}
              </Text>
              <Text className="sum-stat-label">剩余秒数</Text>
            </View>
            <View className="sum-stat">
              <GameGlyph kind="heart" /><Text className="sum-stat-value">{`${matchedPairs}/${level.pairCount}`}</Text>
              <Text className="sum-stat-label">{game.pairsLabel}</Text>
            </View>
            <View className="sum-stat">
              <GameGlyph kind="cards" /><Text className="sum-stat-value">{flips}</Text>
              <Text className="sum-stat-label">{game.flipsLabel}</Text>
            </View>
          </View>
          <View className="sum-hint-row">
            <Text className="sum-header-hint">{`第${level.level}关 · ${level.cardCount}张牌 · 凑${game.targetSum}`}</Text>
            <View className="sum-audio-control" onClick={() => audio.toggleMusic()} ariaLabel={audioState.musicPlaying ? "暂停音乐" : "播放音乐"}><Text className="sum-audio-label">{audioState.musicError ? "音乐重试" : audioState.musicPlaying ? "♫ 停" : audioState.musicPending ? "加载" : "♫ 播"}</Text></View>
            <View className="sum-audio-control" onClick={() => audio.toggleEffects()} ariaLabel={audioState.effectsEnabled ? "关闭音效" : "开启音效"}><Text className="sum-audio-label">{audioState.effectsEnabled ? "音效开" : "音效关"}</Text></View>
          </View>
        </View>
      ) : null}

      <View
        className="widget-body widget-adaptive sum-body"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
      >
        {phase === "loading" ? (
          <Text className="widget-state-message">正在加载数字牌局…</Text>
        ) : null}

        {phase === "error" ? (
          <View className="sum-error">
            <Text className="widget-state-message">卡片数据加载失败，请重试。</Text>
            <View className="sum-retry" onClick={retryCardData} ariaLabel="重新加载卡片数据">
              <Text className="sum-retry-text">重新加载</Text>
            </View>
          </View>
        ) : null}

        {phase === "ready" && game && level && status !== "playing" ? (
          <View className="sum-result">
            <Text className="sum-result-title">{resultTitle}</Text>
            <Text className="sum-result-copy">{resultCopy}</Text>
            <View className="sum-result-stats">
              <View className="sum-result-stat">
                <Text className="sum-result-value">{flips}</Text>
                <Text className="sum-result-label">{game.flipsLabel}</Text>
              </View>
              <View className="sum-result-stat">
                <Text className="sum-result-value">{`${level.timeLimitSec - timeLeft}秒`}</Text>
                <Text className="sum-result-label">用时</Text>
              </View>
              <View className="sum-result-stat">
                <Text className="sum-result-value">{`${matchedPairs}/${level.pairCount}`}</Text>
                <Text className="sum-result-label">{game.pairsLabel}</Text>
              </View>
            </View>
            {currentBest ? (
              <Text className="sum-result-best">{`本关最佳：${currentBest.flips}次翻牌 · ${currentBest.usedSeconds}秒`}</Text>
            ) : null}
          </View>
        ) : null}

        {phase === "ready" && game && level && status === "playing" ? (
          <View className={`sum-board sum-board-l${level.level}`}>
            {deck.map((card) => {
              const cardClass = [
                "sum-card",
                card.state !== "hidden" ? "is-flipped" : "",
                card.state === "matched" ? "is-matched" : "",
                mismatchUids.includes(card.uid) ? "is-mismatch" : "",
                card.value > 5 ? "is-rose" : "is-lilac",
              ].filter(Boolean).join(" ");
              return (
                <View
                  key={card.uid}
                  className={cardClass}
                  onClick={() => handleCardClick(card)}
                  ariaLabel={card.state === "hidden" ? "未翻开的数字牌" : `数字牌 ${card.value}`}
                >
                  <View className="sum-card-face sum-card-back">
                    <Text className="sum-card-mark">?</Text>
                  </View>
                  <View className="sum-card-face sum-card-front">
                    <Text className="sum-card-number">{card.value}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>

      {phase === "ready" && game ? (
        <View className="widget-footer sum-footer">
          <View className="widget-primary-cta sum-footer-cta" onClick={handleFooterAction} ariaLabel={footerLabel}>
            <Text className="widget-primary-cta-text">{footerLabel}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
