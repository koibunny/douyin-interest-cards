import { Injectable } from '@nestjs/common';
import type { CardData, NumberGameConfig, NumberLevelConfig, NumberViewPayload } from './card-data.types';

/**
 * 关卡牌数曲线：
 * 第 1 关 4 张，第 2 关 8 张，第 3 关 10 张，之后每关增加 10 张，直到 100 张。
 * 100 张是手机端单屏可操作的硬上限；OpenCard 固定小窗只承载前 3 关。
 */
const LEVEL_CARD_COUNTS = [4, 8, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const OPEN_CARD_MAX_LEVEL = 3;

function buildLevels(): NumberLevelConfig[] {
  return LEVEL_CARD_COUNTS.map((cardCount, index) => {
    const pairCount = cardCount / 2;
    const columns = cardCount === 4 ? 2 : cardCount === 8 ? 4 : 5;
    return {
      level: index + 1,
      cardCount,
      pairCount,
      // 每对牌给 8 秒基础思考时间，另加 20 秒开局时间。
      timeLimitSec: 20 + pairCount * 8,
      columns,
      rows: cardCount / columns,
      openCardSupported: index < OPEN_CARD_MAX_LEVEL,
    };
  });
}

const NUMBER_GAME: NumberGameConfig = {
  targetSum: 10,
  minValue: 1,
  maxValue: 9,
  openCardMaxLevel: OPEN_CARD_MAX_LEVEL,
  maxLevel: LEVEL_CARD_COUNTS.length,
  levels: buildLevels(),
  initialHint: '翻开两张数字牌，相加等于 10 即可配对。',
  matchHint: '凑十成功，继续寻找下一对。',
  mismatchHint: '两张牌的和不是 10，记住位置再试。',
  timeoutTitle: '时间到',
  timeoutCopy: '本关限时结束，调整节奏后再试一次。',
  winTitle: '本关凑十完成',
  winCopy: '所有数字牌都已配对，继续挑战下一关。',
  finalWinTitle: '全部关卡通关',
  finalWinCopy: '你完成了从 4 张到 100 张的凑十挑战。',
  openCardFinalWinTitle: '卡面试玩完成',
  openCardFinalWinCopy: '前 3 关已完成，完整 12 关请进入落地页挑战。',
  nextLabel: '下一关',
  retryLabel: '重试本关',
  restartLabel: '重新开始',
  startLabel: '开始凑十',
  levelLabel: '关卡',
  timeLabel: '剩余',
  pairsLabel: '配对',
  flipsLabel: '翻牌',
  bestLabel: '最佳',
  rules: [
    '牌面数字为 1 到 9，两张牌相加等于 10 才算配对。',
    '配对组合包括 1+9、2+8、3+7、4+6 和 5+5。',
    '翻牌次数不限，但每关都有倒计时。',
    '第 1 关 4 张，第 2 关 8 张，第 3 关 10 张，之后每关增加 10 张。',
    '完整 12 关在落地页进行，最终关卡为 100 张牌。',
  ],
};

function buildView(hint: string): NumberViewPayload {
  return {
    title: '数字凑十翻牌',
    subtitle: '限时凑十 · 数字记忆挑战',
    ctaLabel: NUMBER_GAME.startLabel,
    game: NUMBER_GAME,
  };
}

const DEFAULT_CARD_DATA: CardData = {
  contractVersion: '2.0.0',
  displayMode: 'initial',
  views: {
    initial: buildView(NUMBER_GAME.initialHint),
    playing: buildView(NUMBER_GAME.matchHint),
    result: buildView(NUMBER_GAME.winCopy),
  },
  userState: {
    hasExpanded: false,
  },
  meta: {
    source: 'number-sum-memory-game',
  },
};

@Injectable()
export class CardDataService {
  /**
   * 组装 CardData payload。当前游戏配置为固定静态内容；
   * 后续若接入用户成绩、题库或服务端生成，再在此读取 DB/LLM/OpenAPI。
   */
  async buildCardData(_openId?: string, _delegateToken?: string): Promise<CardData> {
    return DEFAULT_CARD_DATA;
  }

  async buildDyCardResponse(openId?: string, delegateToken?: string): Promise<{ success: boolean; data: string }> {
    try {
      const payload = await this.buildCardData(openId, delegateToken);
      return {
        success: true,
        data: JSON.stringify(payload),
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '获取卡片数据失败';
      console.error('[CardData] build failed:', error);
      return {
        success: false,
        data: JSON.stringify({ error: message }),
      };
    }
  }
}
