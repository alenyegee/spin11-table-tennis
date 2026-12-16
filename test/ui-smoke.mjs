/* 浏览器端冒烟测试：真人抽卡、不剧透的图鉴、专属登场特效、对战与控制。
 * 依赖 playwright-core（系统 Chrome / Edge 即可，无需下载浏览器）。
 * 运行：npm install --no-save playwright-core && npm run test:ui
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium = null;
for (const mod of ['playwright-core', join(root, '.tools/node_modules/playwright-core')]) {
  try { ({ chromium } = require(mod)); break; } catch (e) { /* try next */ }
}
if (!chromium) throw new Error('请先安装 playwright-core：npm install --no-save playwright-core');

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
const executablePath = browserCandidates.find(p => existsSync(p));
if (!executablePath) throw new Error('未找到 Chrome / Edge，请设置 CHROME_PATH');

const outDir = join(root, 'test-output');
mkdirSync(outDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const checkNoErrors = (label) => assert.deepEqual(errors, [], `${label} 出现脚本错误: ${errors.join(' | ')}`);

const url = pathToFileURL(join(root, 'index.html')).href;
await page.goto(url, { waitUntil: 'load' });
await sleep(500);

// 1. 首页：不再出现任何彩蛋剧透
assert.equal(await page.title(), '旋球十一 SPIN 11｜抽卡挑战 WTT 世界前十');
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
const homeText = await page.locator('#screen-home').innerText();
assert.ok(!/王楚钦|\bUR\b|唯一/.test(homeText), '首页不应暗示隐藏彩蛋的身份或稀有度');
assert.match(homeText, /隐藏彩蛋/);
assert.equal(await page.locator('#btnUrTeaser').count(), 0);
assert.equal(await page.locator('.js-sound').first().getAttribute('aria-label'), '关闭声音');
await page.click('#btnSound'); await sleep(80);
assert.equal(await page.locator('#btnSound').getAttribute('aria-label'), '开启声音');
await page.click('#btnSound'); await sleep(80);
await page.screenshot({ path: join(outDir, '01-home.png') });
// 首页中性彩蛋入口 → 抽卡
await page.click('#btnMystery'); await sleep(300);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'draw');
await page.click('#btnDrawBack'); await sleep(280);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');

// 2. 玩法说明
await page.click('#btnHow'); await sleep(280);
assert.equal(await page.locator('#howModal').getAttribute('hidden'), null);
for (const tab of ['spin', 'skill', 'rules', 'control']) {
  await page.click(`#howTabs button[data-how="${tab}"]`); await sleep(70);
  assert.ok((await page.locator('#howPanel').innerText()).length > 80);
  if (tab === 'skill') assert.match(await page.locator('#howPanel').innerText(), /王之爆冲/);
}
await page.click('#btnHowClose'); await sleep(150);
assert.equal(await page.locator('#howModal').getAttribute('hidden'), '');

// 3. 抽卡：三张牌背不剧透；翻牌后播放专属登场秀
await page.click('#btnDraw'); await sleep(350);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'draw');
assert.equal(await page.locator('.draw-card').count(), 3);
assert.equal(await page.locator('#btnFight').isDisabled(), true);
const drawCopy = await page.locator('.draw-copy').innerText();
const drawFoot = await page.locator('.draw-screen .screen-foot').innerText();
assert.ok(!/王楚钦|\bUR\b|唯一|4\.5%/.test(drawCopy + drawFoot), '抽卡页不应剧透隐藏款');
assert.match(drawCopy, /等概率/, '抽卡页应明示全员等概率');
assert.match(drawFoot, /每个卡位 5%/, '抽卡页应明示每个卡位 5%');
await page.screenshot({ path: join(outDir, '02-draw-backs.png') });
const firstPlayer = await page.evaluate(() => window.__spin11.state.drawCards[1]);
await page.locator('.draw-card').nth(1).click(); await sleep(1380);
assert.equal(await page.evaluate(() => window.__spin11.Showcase.open), true, '翻牌后应自动播放该选手的专属登场秀');
assert.equal(await page.locator('#psName').innerText(), firstPlayer.name);
assert.equal(await page.locator('#psPhoto').evaluate(img => img.naturalWidth > 0), true, '登场卡应显示真人照片');
assert.equal(await page.locator('.card-front .cf-photo').nth(1).evaluate(img => img.naturalWidth > 0), true, '翻开的卡面应显示真人照片');
await page.screenshot({ path: join(outDir, '03-draw-showcase.png') });
await page.locator('#pullShowcase').click({ position: { x: 24, y: 430 } }); await sleep(520);
assert.equal(await page.evaluate(() => window.__spin11.Showcase.open), false);
assert.equal(await page.locator('#drawResultBody').isVisible(), true);
assert.equal(await page.locator('#btnFight').isEnabled(), true);
assert.equal(await page.locator('#drawResultBody .dr-thumb img').evaluate(img => img.naturalWidth > 0), true);
assert.match(await page.locator('#drawResultBody').innerText(), new RegExp(firstPlayer.name));
await page.screenshot({ path: join(outDir, '04-draw-result.png') });
await page.click('#btnRedraw'); await sleep(450);
assert.equal(await page.locator('#btnFight').isDisabled(), true);
assert.equal(await page.locator('#drawPlaceholder').isVisible(), true);

// 4. 强制抽到隐藏彩蛋王楚钦 → 最高规格 UR 龙焰登场；同时验证另一选手的特效配置不同
await page.evaluate(() => {
  // 等概率抽卡由 DATA.drawOpponents 完成（单元测试已做 12 万轮均匀性校验）；
  // UI 测试临时替换发牌结果，以稳定验证隐藏彩蛋与不同等阶的登场秀。
  const D = window.__spin11.DATA, original = D.drawOpponents;
  D.drawOpponents = () => [D.BY_ID.wangcq, D.BY_ID.sora, D.BY_ID.sys];
  window.__spin11.prepareDraw();
  D.drawOpponents = original;
});
await sleep(150);
const forced = await page.evaluate(() => window.__spin11.state.drawCards.map(p => ({ id: p.id, tier: p.fx.tier, power: p.fx.power, title: p.fx.title, shape: p.fx.shape })));
assert.equal(forced[0].id, 'wangcq');
assert.equal(forced[0].tier, 'UR');
assert.equal(forced[0].power, 12);
assert.equal(forced[0].shape, 'flame');
assert.equal(forced[1].tier, 'SSR+', '同批第二张来自排名 1 的 SSR+ 池');
await page.locator('.draw-card').nth(0).click(); await sleep(1480);
assert.equal(await page.evaluate(() => window.__spin11.Showcase.open), true, '抽到隐藏款应自动播放 UR 登场秀');
assert.equal(await page.locator('#pullShowcase').getAttribute('data-tier'), 'UR');
assert.equal(await page.locator('#psBigType').innerText(), 'UR');
assert.equal(await page.locator('#psBigType').isVisible(), true);
assert.equal(await page.locator('#psTitle').innerText(), '龙焰焚天');
assert.equal(await page.locator('#psName').innerText(), '王楚钦');
assert.equal(await page.locator('#psPhoto').evaluate(img => img.naturalWidth > 0), true);
assert.ok((await page.locator('#psPhoto').getAttribute('src')).startsWith('data:image/webp;base64,'));
assert.equal(await page.locator('#psRings i').count(), 3);
await page.screenshot({ path: join(outDir, '05-ur-easter-egg.png') });
await page.locator('#pullShowcase').click({ position: { x: 24, y: 430 } }); await sleep(520);
assert.equal(await page.evaluate(() => window.__spin11.Showcase.open), false);
assert.match(await page.locator('#drawResultBody').innerText(), /王楚钦/);
assert.match(await page.locator('#drawResultBody').innerText(), /UR/);
assert.match(await page.locator('#btnFight').innerText(), /迎战 王楚钦/);

// 另一选手（费利克斯）的登场秀必须使用不同的主题/形状/标题
await page.evaluate(() => { window.__spin11.Showcase.show(window.__spin11.DATA.BY_ID.felix, { duration: 99999 }); });
await sleep(500);
const other = await page.evaluate(() => ({
  tier: document.querySelector('#pullShowcase').dataset.tier,
  power: document.querySelector('#pullShowcase').dataset.power,
  pattern: document.querySelector('#psPattern').dataset.pattern,
  title: document.querySelector('#psTitle').textContent,
  rings: document.querySelectorAll('#psRings i').length,
  color: document.querySelector('#pullShowcase').style.getPropertyValue('--fx-b')
}));
assert.equal(other.tier, 'SSR');
assert.equal(other.power, '8');
assert.notEqual(other.title, '龙焰焚天');
assert.notEqual(other.pattern, 'ember');
assert.ok(other.rings < 3, '排名 3 的特效应比 UR 低调');
await page.evaluate(() => window.__spin11.Showcase.hide()); await sleep(450);
await page.click('#btnFight'); await sleep(550);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'game');
assert.equal(await page.locator('#gameAiName').innerText(), '王楚钦');
checkNoErrors('抽卡/彩蛋登场特效/进入比赛');
await page.screenshot({ path: join(outDir, '06-game.png') });

// 5. 对王楚钦：王之爆冲 / 遮挡发球 → 班门弄斧（无效果）；将军拔剑仍可用且限一次
await sleep(120);
const vsWang = await page.locator('.skill-btn').evaluateAll(btns => btns.map(b => ({ key: b.dataset.skill, text: b.innerText.replace(/\n/g, ' | '), disabled: b.disabled, blocked: b.classList.contains('is-blocked'), countHidden: b.querySelector('.skill-count').hidden })));
const skW = vsWang.find(x => x.key === 'wang'), skJ = vsWang.find(x => x.key === 'jiang'), skH = vsWang.find(x => x.key === 'hide');
assert.match(skW.text, /班门弄斧/); assert.match(skW.text, /无任何效果/); assert.equal(skW.disabled, true); assert.equal(skW.blocked, true); assert.equal(skW.countHidden, true);
assert.match(skH.text, /班门弄斧/); assert.equal(skH.disabled, true); assert.equal(skH.blocked, true);
assert.match(skJ.text, /将军拔剑/); assert.ok(!/班门弄斧/.test(skJ.text));
const blockedTry = await page.evaluate(() => {
  const m = window.__spin11.state.match;
  const before = { p: m.scores.player, a: m.scores.ai, w: m.skills.wang.used, h: m.skills.hide.used };
  document.querySelector('.skill-btn[data-skill="wang"]').click();
  document.querySelector('.skill-btn[data-skill="hide"]').click();
  return { before, after: { p: m.scores.player, a: m.scores.ai, w: m.skills.wang.used, h: m.skills.hide.used } };
});
assert.deepEqual(blockedTry.after, blockedTry.before, '班门弄斧必须无任何效果');
// 将军拔剑：把状态设为对手来球，再通过 UI 点击（概率结果由单元测试覆盖）
await page.evaluate(() => {
  const m = window.__spin11.state.match;
  m.setupServe('player', false); m.phase = 'rally'; m.player.hitY = -5; m.ai.hitY = 5;
  m.ball = { x: 0.1, y: -0.65, z: 3, vx: 0, vy: 0, vz: 0, top: 0, side: 0, lastHit: 'ai', validBounce: true, isServe: false, dead: false, targetX: 0.1, age: 0, sinceHit: 0.2, bounces: 1, netTouch: false, error: null };
});
await sleep(130);
assert.equal(await page.locator('.skill-btn[data-skill="jiang"]').isEnabled(), true, '对王楚钦时将军拔剑应可用');
await page.locator('.skill-btn[data-skill="jiang"]').click(); await sleep(180);
await page.screenshot({ path: join(outDir, '07-skills-vs-wang.png') });
assert.equal(await page.evaluate(() => window.__spin11.state.match.skills.jiang.used), true, '点击将军拔剑后本场次数应消耗');
assert.match(await page.locator('.skill-btn[data-skill="jiang"]').innerText(), /已使用/);
assert.equal(await page.locator('.skill-btn[data-skill="jiang"]').isDisabled(), true);
await page.evaluate(() => { window.__spin11.state.match.setupServe('player', false); });
await sleep(110);
assert.match(await page.locator('.skill-btn[data-skill="hide"]').innerText(), /班门弄斧/);
checkNoErrors('对王楚钦的技能限制');

// 6. 暂停 / 继续 / 键盘 / 拖动 / 发球
await page.click('#btnGamePause'); await sleep(200);
assert.equal(await page.evaluate(() => window.__spin11.state.paused), true);
await page.click('#btnResume'); await sleep(170);
assert.equal(await page.evaluate(() => window.__spin11.state.paused), false);
const beforeX = await page.evaluate(() => window.__spin11.state.match.player.x);
await page.mouse.move(195, 450); await page.mouse.down(); await page.mouse.move(255, 450, { steps: 6 }); await page.mouse.up(); await sleep(60);
const afterX = await page.evaluate(() => window.__spin11.state.match.player.x);
assert.ok(Math.abs(afterX - beforeX) > 0.05, `拖动应微调站位：${beforeX} -> ${afterX}`);
await page.evaluate(() => { window.__spin11.state.match.setupServe('player', false); });
await sleep(80);
await page.keyboard.press('2'); await sleep(160);
assert.equal(await page.evaluate(() => window.__spin11.state.match.phase), 'rally', '按 2 应发出上旋球');
await page.screenshot({ path: join(outDir, '08-rally.png') });
await page.keyboard.press('p'); await sleep(180);
assert.equal(await page.evaluate(() => window.__spin11.state.pauseOpen), true);
await page.click('#btnQuitMatch'); await sleep(300);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
checkNoErrors('比赛控制');

// 7. 对非王楚钦对手：三个技能正常显示；遮挡发球与王之爆冲可通过 UI 使用且只能一次
await page.evaluate(() => window.__spin11.startMatch(window.__spin11.DATA.BY_ID.sora)); await sleep(350);
await page.evaluate(() => { const m = window.__spin11.state.match; m.setupServe('player', false); }); await sleep(130);
const vsOther = await page.locator('.skill-btn').evaluateAll(btns => btns.map(b => ({ key: b.dataset.skill, text: b.innerText.replace(/\n/g, ' | '), disabled: b.disabled, blocked: b.classList.contains('is-blocked') })));
assert.ok(vsOther.every(x => !x.blocked), '对非王楚钦对手不应出现班门弄斧');
assert.match(vsOther.find(x => x.key === 'hide').text, /遮挡发球/);
assert.equal(vsOther.find(x => x.key === 'hide').disabled, false, '己方发球时遮挡发球应可用');
assert.equal(vsOther.find(x => x.key === 'wang').disabled, true, '发球等待时相持技能不可用');
await page.locator('.skill-btn[data-skill="hide"]').click(); await sleep(220);
assert.equal(await page.evaluate(() => window.__spin11.state.match.skills.hide.used), true, '点击遮挡发球后次数应消耗');
assert.match(await page.locator('.skill-btn[data-skill="hide"]').innerText(), /已使用/);
assert.equal(await page.locator('.skill-btn[data-skill="hide"]').isDisabled(), true);
// 再摆一次对手来球的相持状态，点击王之爆冲；无论命中还是出界，技能次数都必须消耗
await page.evaluate(() => {
  const m = window.__spin11.state.match;
  m.setupServe('player', false); m.phase = 'rally'; m.player.hitY = -5; m.ai.hitY = 5;
  m.ball = { x: 0.1, y: -0.65, z: 3, vx: 0, vy: 0, vz: 0, top: 0, side: 0, lastHit: 'ai', validBounce: true, isServe: false, dead: false, targetX: 0.1, age: 0, sinceHit: 0.2, bounces: 1, netTouch: false, error: null };
});
await sleep(130);
assert.equal(await page.locator('.skill-btn[data-skill="wang"]').isEnabled(), true, '对手来球时王之爆冲应可用');
await page.locator('.skill-btn[data-skill="wang"]').click(); await sleep(220);
await page.screenshot({ path: join(outDir, '09-skills-used.png') });
assert.equal(await page.evaluate(() => window.__spin11.state.match.skills.wang.used), true, '点击王之爆冲后次数应消耗');
assert.match(await page.locator('.skill-btn[data-skill="wang"]').innerText(), /已使用/);
assert.equal(await page.locator('.skill-btn[data-skill="wang"]').isDisabled(), true);
checkNoErrors('玩家技能 UI');
await page.click('#btnGamePause'); await sleep(150);
await page.click('#btnQuitMatch'); await sleep(250);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');

// 8. 图鉴：真人头像；不出现任何稀有度/UR 提示；点击王楚钦不触发特效；可直接挑战
await page.click('#btnRoster'); await sleep(350);
if (!(await page.locator('#rosterTabs button[data-gender="F"]').evaluate(e => e.classList.contains('active')))) {
  await page.click('#rosterTabs button[data-gender="F"]'); await sleep(180);
}
assert.equal(await page.locator('.roster-card').count(), 10);
assert.match((await page.locator('#rosterGrid').innerText()), /孙颖莎/);
assert.equal(await page.locator('.roster-card .rc-photo img').first().evaluate(img => img.naturalWidth > 0), true, '图鉴应显示真人头像');
const rosterText = await page.locator('#screen-roster').innerText();
assert.ok(!/\bUR\b|稀有度|唯一|UR 王/.test(rosterText), '图鉴不应提示任何选手的稀有度或特效');
await page.locator('.roster-card[data-id="sys"]').click(); await sleep(160);
assert.equal(await page.locator('#rdName').innerText(), '孙颖莎');
assert.equal(await page.locator('#rdAvatar img').evaluate(img => img.naturalWidth > 0), true);
await page.screenshot({ path: join(outDir, '10-roster.png') });
await page.click('#rosterTabs button[data-gender="M"]'); await sleep(220);
await page.locator('.roster-card[data-id="wangcq"]').click(); await sleep(550);
assert.equal(await page.evaluate(() => window.__spin11.Showcase.open), false, '图鉴里点王楚钦不应触发/提示 UR 特效');
assert.equal(await page.locator('#rdName').innerText(), '王楚钦');
assert.match(await page.locator('#rdRank').innerText(), /NO\.02/);
assert.equal(await page.locator('#rosterDock .tier-tag').count(), 0);
await page.locator('#btnChallenge').click(); await sleep(450);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'game');
assert.equal(await page.locator('#gameAiName').innerText(), '王楚钦');
checkNoErrors('图鉴');

// 9. 返回首页
await page.click('#btnGamePause'); await sleep(150);
await page.click('#btnQuitMatch'); await sleep(220);
await page.click('#btnRoster'); await sleep(220);
await page.click('#btnRosterBack'); await sleep(220);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
checkNoErrors('收尾');

console.log('UI smoke passed: 真人抽卡 / 排名主题特效 / 隐藏彩蛋 / 不剧透图鉴 / 玩家技能 / 对战 / 暂停 / 键盘 / 拖动');
await browser.close();
