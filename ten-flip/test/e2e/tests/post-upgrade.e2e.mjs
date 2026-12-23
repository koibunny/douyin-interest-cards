import { test, expect } from '../sdk.mjs';
import { finishFirstLevel, waitFeedReady, LANDING_READY_TEXT, CTA_LABEL, WIN_TEXT } from './helpers.mjs';

test('个人页作品卡内唯一入口进入落地页', {
  tags: ['smoke', 'navigation'], checkpoints: ['卡内结果', '目标页'], requireFollow: true,
}, async ({ page }) => {
  await page.open('feed', { previewScene: 'post' });
  await waitFeedReady(page);
  await page.screenshot({ path: 'post-feed-initial.png' });
  await finishFirstLevel(page);
  await expect(page).toContainText(WIN_TEXT);
  const snap = await page.snapshot();
  const landingCtas = (snap.controls || []).filter(control => control.label === CTA_LABEL);
  await page.require(landingCtas.length === 1, `卡内落地页入口应唯一，实际 ${landingCtas.length} 个`);
  await page.checkpoint('卡内结果');
  await page.screenshot({ path: 'post-feed-result.png' });
  await page.follow(CTA_LABEL);
  await expect(page).toHaveRoute('pages/index/index');
  await expect(page).toContainText(LANDING_READY_TEXT);
  await page.checkpoint('目标页');
  await page.screenshot({ path: 'post-landing-ready.png' });
});

test('小卡343x300初始与结果态', { tags: ['layout'], checkpoints: ['小卡初始', '小卡结果'] }, async ({ page }) => {
  await page.open('feed', { previewScene: 'post' });
  await waitFeedReady(page);
  await page.setCardFrame({ width: 343, height: 300 });
  await page.assertCardLayout({ width: 343, height: 300, contain: ['.sum-header', '.sum-board', '.widget-footer'], disjoint: ['.sum-header', '.sum-board', '.widget-footer'] });
  await page.screenshot({ path: 'small-feed-initial.png' });
  await page.checkpoint('小卡初始');
  await finishFirstLevel(page);
  await expect(page).toContainText(WIN_TEXT);
  await page.assertCardLayout({ width: 343, height: 300, contain: ['.sum-result', '.sum-landing-cta', '.widget-footer'], disjoint: ['.sum-result', '.widget-footer'] });
  await page.screenshot({ path: 'small-feed-result.png' });
  await page.checkpoint('小卡结果');
});

test('高卡370x442同状态对照', { tags: ['layout'], checkpoints: ['高卡初始', '高卡结果'] }, async ({ page }) => {
  await page.open('feed', { previewScene: 'post' });
  await waitFeedReady(page);
  await page.setCardFrame({ width: 370, height: 442 });
  await page.assertCardLayout({ width: 370, height: 442, contain: ['.sum-header', '.sum-board', '.widget-footer'], disjoint: ['.sum-header', '.sum-board', '.widget-footer'] });
  await page.screenshot({ path: 'tall-feed-initial.png' });
  await page.checkpoint('高卡初始');
  await finishFirstLevel(page);
  await expect(page).toContainText(WIN_TEXT);
  await page.assertCardLayout({ width: 370, height: 442, contain: ['.sum-result', '.sum-landing-cta', '.widget-footer'], disjoint: ['.sum-result', '.widget-footer'] });
  await page.screenshot({ path: 'tall-feed-result.png' });
  await page.checkpoint('高卡结果');
});

test('落地页主路径smoke', { tags: ['smoke', 'landing'], checkpoints: ['落地页就绪'] }, async ({ page }) => {
  await page.open('landing', { readyText: LANDING_READY_TEXT });
  await expect(page).toContainText('最高成绩');
  await page.screenshot({ path: 'landing-initial.png' });
  await page.checkpoint('落地页就绪');
});
