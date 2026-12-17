import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateMatch, mulberry32 } from './sim-bot.mjs';
const require = createRequire(import.meta.url);
const DATA = require('../src/data.js');
const E = require('../src/engine.js');
const P = E._physics;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function inRange(v, a, b) { assert.ok(v >= a && v <= b, `${v} not in [${a}, ${b}]`); }

test('WTT 2026 第51周数据：男女各10人、排名连续；唯一隐藏 UR 为 power 12', () => {
  assert.equal(DATA.PLAYERS.length, 20);
  for (const g of ['M', 'F']) {
    const list = DATA.PLAYERS.filter(p => p.gender === g);
    assert.equal(list.length, 10);
    assert.deepEqual(list.map(p => p.rank).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(new Set(list.map(p => p.id)).size, 10);
  }
  const ur = DATA.PLAYERS.filter(p => p.fx.tier === 'UR');
  assert.deepEqual(ur.map(p => p.id), ['wangcq']);
  assert.equal(DATA.BY_ID.wangcq.fx.special, true);
  assert.equal(DATA.BY_ID.wangcq.fx.power, 12);
  assert.equal(DATA.BY_ID.wangcq.fx.title, '龙焰焚天');
  assert.equal(DATA.BY_ID.wangcq.rarity, undefined);
  assert.equal(DATA.BY_ID.wangcq.name, '王楚钦');
  assert.equal(DATA.BY_ID.wangcq.rank, 2);
  assert.equal(DATA.BY_ID.wangcq.points, 6738);
  assert.equal(DATA.BY_ID.sora.rank, 1);
  assert.equal(DATA.BY_ID.sora.points, 7680);
  assert.equal(DATA.BY_ID.sys.rank, 1);
  assert.equal(DATA.BY_ID.sys.points, 9761);
  assert.deepEqual(DATA.PLAYERS.filter(p => p.gender === 'M').sort((a, b) => a.rank - b.rank).map(p => p.name),
    ['松岛辉空', '王楚钦', '费利克斯·勒布伦', '张本智和', '雨果·卡尔德拉诺', '林昀儒', '特鲁斯·莫雷加德', '张禹珍', '户上隼辅', '艾利克斯·勒布伦']);
  assert.deepEqual(DATA.PLAYERS.filter(p => p.gender === 'F').sort((a, b) => a.rank - b.rank).map(p => p.name),
    ['孙颖莎', '王曼昱', '张本美和', '王艺迪', '蒯曼', '早田希娜', '陈幸同', '陈熠', '佐藤瞳', '大藤沙月']);
  assert.equal(DATA.BY_ID.otomo.en, 'Satsuki Odo');
});

test('20 位选手各有独立的抽卡登场特效，华丽度随排名递减（隐藏彩蛋除外）', () => {
  const players = DATA.PLAYERS;
  assert.equal(new Set(players.map(p => p.fx.title)).size, 20, '每个登场标题必须不同');
  assert.equal(new Set(players.map(p => p.fx.sigil)).size, 20, '每个印记必须不同');
  assert.equal(new Set(players.map(p => p.fx.shape)).size, 20, '每个粒子形状必须不同');
  assert.equal(new Set(players.map(p => p.fx.notes.join(','))).size, 20, '每个音效动机必须不同');
  assert.equal(new Set(players.map(p => p.fx.colors.join(','))).size, 20, '每个主题配色必须不同');
  for (const p of players) {
    const fx = p.fx;
    assert.ok(fx.notes.length >= 4 && fx.notes.length <= 8);
    assert.ok(fx.colors.length === 3 && fx.colors.every(c => /^#[0-9a-f]{6}$/i.test(c)));
    if (p.id === 'wangcq') {
      assert.equal(fx.power, 12);
      assert.equal(fx.tier, 'UR');
      assert.ok(fx.rays && fx.seconds > 4000, '隐藏彩蛋必须是最高规格的 UR 级特效');
    } else {
      assert.equal(fx.power, 11 - p.rank, '其余选手的华丽度必须按单打世界排名递减');
      assert.ok(fx.seconds < 3600);
      assert.ok(!fx.special);
    }
  }
  // 排名 1 的两位选手拥有 non-UR 中最高档，排名 10 的两位最低档
  assert.equal(DATA.BY_ID.sora.fx.tier, 'SSR+');
  assert.equal(DATA.BY_ID.sys.fx.tier, 'SSR+');
  assert.equal(DATA.BY_ID.alexis.fx.tier, 'SR');
  assert.equal(DATA.BY_ID.otomo.fx.tier, 'SR');
  assert.ok(DATA.BY_ID.sora.fx.seconds > DATA.BY_ID.alexis.fx.seconds);
  assert.equal(DATA.PLAYERS.filter(p => p.fx.tier === 'UR').length, 1);
});

test('20 张真人头像素材存在，并已内联进 index.html', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /window\.TTPhotos\s*=\s*\{/);
  for (const p of DATA.PLAYERS) {
    const file = join(ROOT, 'assets', 'players', p.id + '.webp');
    assert.ok(existsSync(file), `缺少头像素材 ${p.id}.webp`);
    assert.ok(statSync(file).size > 5000, `${p.id}.webp 过小，疑似占位图`);
    assert.ok(html.includes('"' + p.id + '":"data:image/webp;base64,'), `index.html 未内联 ${p.id} 的真人头像`);
  }
  assert.ok(html.length > 800000, '内联 20 张真人头像后 index.html 应超过 800KB');
});

test('两段技能得分动画已整理为通用 MP4，并以独立文件加载（兼容微信 / iOS）', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /window\.TTSkillVideos\s*=\s*\{/);
  assert.match(html, /window\.TTSkillVideosFallback\s*=\s*\{/);
  assert.ok(!html.includes('data:video/mp4;base64,'), '技能视频不得内联为 data URI：iOS 微信无法可靠播放');
  for (const [key, file, source] of [
    ['wang', 'assets/skills/wang-blast.mp4', 'assets/skills/source/wzbc.mp4'],
    ['jiang', 'assets/skills/general-sword.mp4', 'assets/skills/source/jjbj.mp4']
  ]) {
    const filePath = join(ROOT, file), sourcePath = join(ROOT, source);
    assert.ok(existsSync(filePath), `缺少技能动画 ${file}`);
    assert.ok(existsSync(sourcePath), `缺少动画原始素材 ${source}`);
    assert.ok(statSync(filePath).size > 200000, `${file} 过小，疑似转码失败`);
    assert.ok(html.includes('"' + key + '":"' + file + '"'), `index.html 未引用 ${key} 的独立视频文件`);
    assert.ok(html.includes('"https://alenyegee.github.io/spin11-table-tennis/' + file + '"'), `缺少 ${key} 的远程兜底地址`);
  }
  assert.ok(html.length < 1600000, '视频外置后 index.html 应回落到约 1.2MB，避免微信加载过重');
});

test('抽卡等概率：20 位选手每个卡位均为 5%，不受排名、等阶或特效影响', () => {
  assert.equal(DATA.RARITY_WEIGHT, undefined, '不应再存在按等阶加权的抽卡配置');
  assert.equal(DATA.TIERS, undefined, '抽卡逻辑不应依赖稀有度等阶');
  const rng = mulberry32(20261217);
  const N = 120000, perSlot = {}, perPlayer = {};
  for (const p of DATA.PLAYERS) { perSlot[p.id] = [0, 0, 0]; perPlayer[p.id] = 0; }
  for (let n = 0; n < N; n++) {
    const cards = DATA.drawOpponents(DATA.PLAYERS, 3, rng);
    assert.equal(cards.length, 3);
    assert.equal(new Set(cards.map(p => p.id)).size, 3, '同一次抽卡的三张牌不得重复');
    for (let s = 0; s < 3; s++) { perSlot[cards[s].id][s]++; perPlayer[cards[s].id]++; }
  }
  // 每个卡位期望 N/20=6000（±350，约 4.6σ）；三张合计每位选手期望 3N/20=18000（±600，约 4.8σ）。
  for (const p of DATA.PLAYERS) {
    for (let s = 0; s < 3; s++) {
      assert.ok(Math.abs(perSlot[p.id][s] - N / 20) < 350, `${p.name} 在卡位 ${s + 1} 的概率偏离 5%：${perSlot[p.id][s]}/${N}`);
    }
    assert.ok(Math.abs(perPlayer[p.id] - N * 3 / 20) < 600, `${p.name} 三张内出现概率偏离 15%：${perPlayer[p.id]}/${N}`);
  }
  // 隐藏彩蛋不能因为特效规格最高而被降低概率：它和其他 19 人完全一致。
  const wang = perPlayer.wangcq;
  for (const p of DATA.PLAYERS) {
    assert.ok(Math.abs(perPlayer[p.id] - wang) < 700, `${p.name} 与隐藏彩蛋的抽中次数差异过大`);
  }
});

function rallyMatchForSkill(opponentId, rng) {
  const m = E.createMatch({ opponent: DATA.BY_ID[opponentId], firstServer: 'player', rng });
  m.phase = 'rally';
  m.ball = {
    x: 0.1, y: -0.78, z: 0.22, vx: 0.2, vy: -2.4, vz: 0.1, top: 60, side: 0,
    lastHit: 'ai', validBounce: true, isServe: false, dead: false, targetX: 0.1,
    age: 0, sinceHit: 0.2, bounces: 1, netTouch: false, error: null
  };
  return m;
}

test('技能限制：面对王楚钦时王之爆冲/遮挡发球不可用（班门弄斧），将军拔剑仍可用', () => {
  const m = rallyMatchForSkill('wangcq', () => 0.1);
  assert.equal(m.isSkillBlocked('wang'), true);
  assert.equal(m.isSkillBlocked('hide'), true);
  assert.equal(m.isSkillBlocked('jiang'), false);
  assert.equal(m.canUseSkill('wang'), false);
  assert.equal(m.canUseSkill('hide'), false);
  assert.equal(m.canUseSkill('jiang'), true);
  let r = m.useSkill('wang');
  assert.deepEqual([r.ok, r.reason], [false, 'blocked']);
  assert.equal(m.skills.wang.used, false);
  assert.deepEqual(m.scores, { player: 0, ai: 0 });
  r = m.useSkill('hide');
  assert.deepEqual([r.ok, r.reason], [false, 'blocked']);
  assert.equal(m.skills.hide.used, false);
  r = m.useSkill('jiang');
  assert.equal(r.ok, true);
  assert.equal(r.success, true);
  assert.deepEqual(m.scores, { player: 1, ai: 0 });
  // 非王楚钦对手时，王之爆冲可用
  const s = rallyMatchForSkill('sora', () => 0.1);
  assert.equal(s.canUseSkill('wang'), true);
  assert.equal(s.isSkillBlocked('wang'), false);
});

test('王之爆冲：75% 直接得分，25% 出界；每场仅一次', () => {
  let m = rallyMatchForSkill('sora', () => 0.7499);
  let r = m.useSkill('wang');
  assert.equal(r.ok, true); assert.equal(r.success, true); assert.equal(r.outcome, 'score');
  assert.deepEqual(m.scores, { player: 1, ai: 0 });
  assert.equal(m.skills.wang.used, true);
  let ev = m.drainEvents();
  assert.ok(ev.some(e => e.type === 'skill' && e.key === 'wang' && e.success === true));
  assert.ok(ev.some(e => e.type === 'point' && e.reason === 'skill_blast' && e.winner === 'player'));
  // 同一场第二次使用必须失败
  m.phase = 'rally'; m.ball.lastHit = 'ai'; m.ball.dead = false;
  const before = m.scores.player;
  r = m.useSkill('wang');
  assert.deepEqual([r.ok, r.reason], [false, 'used']);
  assert.equal(m.scores.player, before);
  // 边界 0.75 不属于 < 0.75：出界，对手得分
  m = rallyMatchForSkill('sora', () => 0.75);
  r = m.useSkill('wang');
  assert.equal(r.ok, true); assert.equal(r.success, false); assert.equal(r.outcome, 'out');
  assert.deepEqual(m.scores, { player: 0, ai: 1 });
  ev = m.drainEvents();
  assert.ok(ev.some(e => e.type === 'point' && e.reason === 'skill_blast_out' && e.winner === 'ai'));
});

test('将军拔剑：55% 直接得分，未命中被防回继续；遮挡发球：仅己方发球可用，60% 直接得分', () => {
  let m = rallyMatchForSkill('sora', () => 0.5499);
  let r = m.useSkill('jiang');
  assert.equal(r.success, true); assert.equal(r.outcome, 'score');
  assert.deepEqual(m.scores, { player: 1, ai: 0 });
  assert.equal(m.skills.jiang.used, true);
  // 未命中：55% 边界，被对手防回，仍是 rally，不得分
  m = rallyMatchForSkill('sora', () => 0.55);
  r = m.useSkill('jiang');
  assert.equal(r.ok, true); assert.equal(r.success, false); assert.equal(r.outcome, 'continue');
  assert.equal(m.phase, 'rally');
  assert.deepEqual(m.scores, { player: 0, ai: 0 });
  assert.equal(m.ball.lastHit, 'player');
  assert.equal(m.skills.jiang.used, true);
  r = m.useSkill('jiang');
  assert.deepEqual([r.ok, r.reason], [false, 'used']);
  assert.ok(m.drainEvents().some(e => e.type === 'hit' && e.by === 'player'));

  // 遮挡发球：仅在己方发球等待阶段可用；60% 直接得分
  m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: () => 0.5999 });
  assert.equal(m.phase, 'serve_wait');
  assert.equal(m.canUseSkill('hide'), true);
  assert.equal(m.canUseSkill('wang'), false);
  r = m.useSkill('hide');
  assert.equal(r.success, true); assert.equal(r.outcome, 'score');
  assert.deepEqual(m.scores, { player: 1, ai: 0 });
  assert.equal(m.skills.hide.used, true);
  let ev = m.drainEvents();
  assert.ok(ev.some(e => e.type === 'point' && e.reason === 'skill_ace' && e.winner === 'player'));
  // 非己方发球 / 回合中不可用，也不会消耗次数
  m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: () => 0.75 });
  r = m.useSkill('hide');
  assert.equal(r.success, false); assert.equal(r.outcome, 'continue');
  assert.equal(m.phase, 'rally');
  assert.deepEqual(m.scores, { player: 0, ai: 0 });
  assert.equal(m.skills.hide.used, true);
  const m2 = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'ai', rng: () => 0.1 });
  assert.equal(m2.canUseSkill('hide'), false);
  r = m2.useSkill('hide');
  assert.deepEqual([r.ok, r.reason], [false, 'not_now']);
  assert.equal(m2.skills.hide.used, false);
});

test('技能概率大样本校验：王之爆冲 75% / 将军拔剑 55% / 遮挡发球 60%', () => {
  const N = 12000;
  for (const [key, expected] of [['wang', 0.75], ['jiang', 0.55], ['hide', 0.60]]) {
    const rng = mulberry32(888 + key.charCodeAt(0));
    let wins = 0;
    for (let i = 0; i < N; i++) {
      const m = key === 'hide'
        ? E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng })
        : rallyMatchForSkill('sora', rng);
      const r = m.useSkill(key);
      assert.equal(r.ok, true);
      if (r.success) wins++;
    }
    const rate = wins / N;
    assert.ok(Math.abs(rate - expected) < 0.02, `${key} 实测 ${rate}，应在 ${expected} ± 0.02`);
  }
});

test('标准器材比例：球台 2.74×1.525m、网高 15.25cm、球径 40mm', () => {
  assert.equal(E.K.L, 2.74);
  assert.equal(E.K.W, 1.525);
  assert.equal(E.K.NET_H, 0.1525);
  assert.ok(Math.abs(E.K.R * 2 - 0.04) < 1e-12);
  assert.equal(E.K.NET_HALF, 0.7625 + 0.1525);
});

test('上旋下扎、下旋上飘；侧旋横向弯曲，左右方向相反', () => {
  const top = P.accel(0, 6, 0, 180, 0);
  const back = P.accel(0, 6, 0, -180, 0);
  assert.ok(top.az < -E.K.G - 0.5, '上旋应产生额外下坠');
  assert.ok(back.az > -E.K.G + 0.5, '下旋应产生升力');
  const right = P.accel(0, 6, 0, 40, 200);
  const left = P.accel(0, 6, 0, 40, -200);
  assert.ok(right.ax > 0.5 && left.ax < -0.5);
  // 落台后：上旋前窜、下旋减速，右侧旋向 +x 拐
  const a = { x: 0, y: 0, z: 0.02, vx: 0, vy: 2.4, vz: -2, top: 180, side: 200 };
  const b = { x: 0, y: 0, z: 0.02, vx: 0, vy: 2.4, vz: -2, top: -180, side: -200 };
  P.bounceOnTable(a); P.bounceOnTable(b);
  assert.ok(a.vy > b.vy, '上旋落台后应比下旋更往前冲');
  assert.ok(a.vx > 0 && b.vx < 0, '左右侧旋落台后应朝相反方向拐');
});

test('击球求解器：五种球路均能过网并落到目标点', () => {
  for (const hitter of ['player', 'ai']) {
    for (const key of E.SHOT_KEYS) {
      const cfg = E.SHOTS[key];
      const start = { x: -0.12, y: hitter === 'player' ? -1.08 : 1.08, z: 0.24 };
      const targetX = 0.34, targetY = hitter === 'player' ? 0.82 : -0.82;
      const shot = P.makeShot(start, targetX, targetY, cfg.top, cfg.side, cfg.time);
      const end = P.integrateFree(start, shot, cfg.top, cfg.side, shot.time, 200);
      assert.ok(Math.abs(end.x - targetX) < 0.035, `${hitter}/${key} x落点偏差 ${end.x}`);
      assert.ok(Math.abs(end.y - targetY) < 0.035, `${hitter}/${key} y落点偏差 ${end.y}`);
      inRange(end.z, E.K.R - 0.005, E.K.R + 0.05);
      const info = P.pathInfo(start, shot, cfg.top, cfg.side, targetY > start.y ? 1 : -1, targetY);
      assert.ok(info.netZ > E.K.NET_H + E.K.R, `${hitter}/${key} 没有过网：${info.netZ}`);
    }
  }
});

test('四种发球均先落己方，再落对方；AI 发球同样合法', () => {
  for (const spin of E.SPIN_KEYS) {
    const m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: mulberry32(11) });
    const res = m.servePlayer(spin);
    assert.equal(res.ok, true);
    let landed = null, firstBounce = null, fault = null;
    for (let i = 0; i < 600 && !landed && !fault; i++) {
      m.update(1 / 120);
      for (const e of m.drainEvents()) {
        if (e.type === 'bounce' && !firstBounce) firstBounce = e;
        if (e.type === 'validLanding') landed = e;
        if (e.type === 'point') fault = e;
      }
    }
    assert.equal(firstBounce.side, 'near', `player ${spin} 第一跳应在己方`);
    assert.ok(landed && landed.kind === 'serve' && landed.side === 'far' && landed.x >= -E.K.HW && landed.x <= E.K.HW, `player ${spin} 未合法落台`);
    assert.equal(fault, null, `player ${spin} 不应发球失误：${fault && fault.reason}`);
  }
  for (const spin of E.SPIN_KEYS) {
    const s = P.buildServe({ server: 'ai', spin, x0: 0, targetX: -0.25, targetY: spin === 'chop' ? -0.4 : -0.7 });
    assert.equal(s.bounces.length, 2);
    assert.equal(s.bounces[0].side, 'far');
    assert.equal(s.bounces[1].side, 'near');
    assert.ok(Math.abs(s.bounces[1].y - (spin === 'chop' ? -0.4 : -0.7)) < 0.22);
  }
});

test('11分制：10平后必须净胜2分；10-0、10-9可正常结束', () => {
  let m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: mulberry32(3) });
  m.scores = { player: 10, ai: 10 }; m.phase = 'rally';
  m.awardPoint('player', 'test'); assert.equal(m.phase, 'point_over'); assert.equal(m.scores.player, 11);
  m.phase = 'rally'; m.awardPoint('player', 'test');
  assert.equal(m.phase, 'match_over'); assert.equal(m.matchWinner, 'player'); assert.deepEqual(m.scores, { player: 12, ai: 10 });
  let m2 = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'ai', rng: mulberry32(4) });
  m2.scores = { player: 10, ai: 0 }; m2.phase = 'rally'; m2.ball = null;
  m2.awardPoint('player', 'test'); assert.equal(m2.phase, 'match_over'); assert.equal(m2.matchWinner, 'player');
  let m3 = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'ai', rng: mulberry32(5) });
  m3.scores = { player: 10, ai: 9 }; m3.phase = 'rally'; m3.ball = null;
  m3.awardPoint('player', 'test'); assert.equal(m3.phase, 'match_over'); assert.deepEqual(m3.scores, { player: 11, ai: 9 });
});

test('发球轮换：每2分换发，10平后每分换发', () => {
  for (const first of ['player', 'ai']) {
    const m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: first, rng: mulberry32(1) });
    const next = first === 'player' ? 'ai' : 'player';
    for (let total = 0; total < 20; total++) {
      assert.equal(m.serverFor(total), Math.floor(total / 2) % 2 === 0 ? first : next, `total=${total} 发球方错误`);
    }
    assert.equal(m.serverFor(20), first, '10平后第1分由首发方发');
    assert.equal(m.serverFor(21), first === 'player' ? 'ai' : 'player');
    assert.equal(m.serverFor(22), first);
    assert.equal(m.serverFor(23), first === 'player' ? 'ai' : 'player');
  }
});

test('擦网球：发球擦网后合法落台判重发，不计分', () => {
  const m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: mulberry32(7) });
  m.phase = 'rally';
  m.ball = { x: 0.1, y: 0.52, z: 0.02, vx: 0.1, vy: 1.1, vz: 0.2, top: 0, side: 0, lastHit: 'player', isServe: true, serveOwnBounced: true, serveLanded: false, validBounce: false, netTouch: true, age: 0, dead: false };
  m.handleTableBounce('far');
  assert.equal(m.phase, 'let_wait');
  assert.equal(m.stats.lets, 1);
  assert.deepEqual(m.scores, { player: 0, ai: 0 });
  for (let i = 0; i < 80; i++) m.update(1 / 60);
  assert.equal(m.phase, 'serve_wait');
  assert.equal(m.server, 'player');
  assert.deepEqual(m.scores, { player: 0, ai: 0 });
});

test('发球先落错半台/二次落己方台面均判失分', () => {
  const m = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: mulberry32(8) });
  m.phase = 'rally';
  m.ball = { x: 0.1, y: 0.52, z: 0.02, vx: 0.1, vy: 1.1, vz: 0.2, top: 0, side: 0, lastHit: 'player', isServe: true, serveOwnBounced: true, serveLanded: false, validBounce: false, netTouch: false, dead: false };
  m.handleTableBounce('near');
  assert.deepEqual(m.scores, { player: 0, ai: 1 });
  const m2 = E.createMatch({ opponent: DATA.BY_ID.sora, firstServer: 'player', rng: mulberry32(9) });
  m2.phase = 'rally';
  m2.ball = { x: 0.1, y: 0.52, z: 0.02, vx: 0.1, vy: 1.1, vz: 0.2, top: 0, side: 0, lastHit: 'player', isServe: true, serveOwnBounced: false, serveLanded: false, validBounce: false, netTouch: false, dead: false };
  m2.handleTableBounce('far');
  assert.deepEqual(m2.scores, { player: 0, ai: 1 });
});

test('智能回球机器人能完成整局：比分合法、数据统计无异常', () => {
  for (let s = 0; s < 6; s++) {
    const opp = DATA.PLAYERS[(s * 7 + 1) % 20];
    const r = simulateMatch(opp, s % 3, 100 + s * 13, { smart: true, firstServer: 'player' });
    assert.equal(r.phase, 'match_over', `对 ${opp.name} 未在时限内结束：${r.score}`);
    const [p, a] = r.score;
    assert.ok(Math.max(p, a) >= 11 && Math.abs(p - a) >= 2, `非法终局比分 ${p}:${a}`);
    assert.ok(p >= 0 && a >= 0);
    assert.ok(r.avgRally > 1 && r.avgRally < 40, `平均回合数异常 ${r.avgRally}`);
    assert.ok(r.time < 300, `单局时长过长 ${r.time}`);
  }
});
