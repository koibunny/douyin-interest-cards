// 项目 E2E 辅助：数字凑十翻牌卡面主路径
export const LANDING_READY_TEXT = '找出相加等于10的配对';
export const CTA_LABEL = '进入落地页挑战完整12关';
export const WIN_TEXT = '本关凑十完成';

const HIDDEN_LABEL = '未翻开的数字牌';
const VALUE_RE = /^数字牌 (\d+)$/;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function clickCard(page, control) {
  // 每次点击前重新解析控件引用，避免跨快照旧 ID 失效。
  const current = await page.snapshot();
  const match = (current.controls || []).find(item => item.id === control.id);
  const target = match && match.label === control.label ? match : control;
  await page.locator(target.id).click();
}

function parseCardLine(controls) {
  const cardControls = controls.filter(control =>
    control.label === HIDDEN_LABEL || VALUE_RE.test(control.label || ''));
  const cardValues = cardControls.map(control =>
    (control.label === HIDDEN_LABEL ? null : Number(control.label.match(VALUE_RE)[1])));
  return { cardControls, cardValues };
}

function hasPairSum10(values) {
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      if (values[i] + values[j] === 10) return true;
    }
  }
  return false;
}

// 第 1 关固定 4 张牌、2 对、凑 10，36 秒限时：
// 先快速翻开未知牌记录每张的值（失配由业务自动盖回），全部已知后按值精确配对。
export async function finishFirstLevel(page) {
  const deadline = Date.now() + 55000;
  const values = new Map(); // 牌序号 -> 数值
  let steps = 0;
  while (Date.now() < deadline) {
    steps += 1;
    if (steps > 90) throw new Error('完成第 1 关步数异常');
    const snap = await page.snapshot();
    if ((snap.text || '').includes(WIN_TEXT)) return;
    const { cardControls, cardValues } = parseCardLine(snap.controls || []);
    cardValues.forEach((value, index) => { if (value !== null) values.set(index, value); });
    const hiddenIdxs = [];
    const revealedIdxs = [];
    cardValues.forEach((value, index) => {
      if (value === null) hiddenIdxs.push(index); else revealedIdxs.push(index);
    });
    const unknownHidden = hiddenIdxs.filter(index => !values.has(index));
    const revealedValuesNow = revealedIdxs.map(index => cardValues[index]);

    if (unknownHidden.length > 0) {
      if (revealedIdxs.length === 0) {
        await clickCard(page, cardControls[unknownHidden[0]]);
        continue;
      }
      if (revealedIdxs.length === 1) {
        const target = unknownHidden.find(index => index !== revealedIdxs[0]) ?? unknownHidden[0];
        await clickCard(page, cardControls[target]);
        continue;
      }
      if (hasPairSum10(revealedValuesNow)) {
        if (unknownHidden.length > 0) await clickCard(page, cardControls[unknownHidden[0]]);
        else await sleep(300);
        continue;
      }
      await sleep(200);
      continue;
    }

    if (revealedIdxs.length >= 2) {
      if (hasPairSum10(revealedValuesNow)) {
        if (hiddenIdxs.length > 0) await clickCard(page, cardControls[hiddenIdxs[0]]);
        else await sleep(300);
      } else {
        await sleep(200);
      }
      continue;
    }
    if (revealedIdxs.length === 1) {
      const current = cardValues[revealedIdxs[0]];
      const partner = hiddenIdxs.find(index => values.get(index) === 10 - current) ?? hiddenIdxs[0];
      if (partner !== undefined) {
        await clickCard(page, cardControls[partner]);
        continue;
      }
      await sleep(200);
      continue;
    }
    if (hiddenIdxs.length > 0) {
      await clickCard(page, cardControls[hiddenIdxs[0]]);
      continue;
    }
    await sleep(300);
  }
  throw new Error('完成第 1 关超时');
}

export async function waitFeedReady(page) {
  await page.waitForText('凑10');
}