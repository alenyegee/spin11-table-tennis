/* Headless balance / regression simulation.
 * Run: node test/sim-bot.mjs [matchesPerConfig]
 * Uses a "smart" bot that reads the same on-screen return advice a player sees.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const DATA = require('../src/data.js');
const E = require('../src/engine.js');

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function simulateMatch(opponent, difficulty, seed, opts = {}) {
  const smart = opts.smart !== false;
  const rng = mulberry32(seed);
  const m = E.createMatch({ opponent, difficulty, firstServer: opts.firstServer || 'player', rng });
  let t = 0, chosenFor = null, pendingSpin = null;
  const points = [];
  let totalRally = 0, aiHits = 0, playerHits = 0;
  while (m.phase !== 'match_over' && t < 300) {
    if (m.phase === 'serve_wait') {
      if (!pendingSpin) pendingSpin = ['loop', 'chop', 'left', 'right'][Math.floor(rng() * 4)];
      m.playerShoot(pendingSpin); pendingSpin = null;
    } else if (m.phase === 'rally' && m.ball && m.ball.lastHit === 'ai') {
      const key = m.ball.sinceHit + '|' + m.ball.lastShot + '|' + m.rallyHits;
      if (chosenFor !== key && m.pendingShot === null) {
        chosenFor = key;
        const adv = m.getReturnAdvice();
        let choice = 'loop';
        if (adv.kind === 'incoming') {
          if (!smart) choice = ['drive', 'loop', 'chop', 'left', 'right'][Math.floor(rng() * 5)];
          else if (m.ball.lastShot === 'chop') choice = rng() < 0.55 ? 'loop' : 'chop';
          else {
            const good = adv.good.slice();
            choice = good[Math.floor(rng() * good.length)];
            if (choice === 'drive' && rng() < 0.2) choice = 'loop';
          }
        }
        m.playerShoot(choice);
      }
    }
    m.update(1 / 60); t += 1 / 60;
    for (const e of m.drainEvents()) {
      if (e.type === 'point') { points.push({ winner: e.winner, reason: e.reason, rally: e.rallyHits }); totalRally += e.rallyHits; }
      if (e.type === 'hit') { if (e.by === 'ai') aiHits++; else playerHits++; }
    }
  }
  return {
    phase: m.phase, winner: m.matchWinner, score: [m.scores.player, m.scores.ai],
    time: t, points, avgRally: points.length ? totalRally / points.length : 0,
    aiHits, playerHits, stats: m.stats
  };
}

function main() {
  const count = Number(process.argv[2] || 30);
  const cases = [['王楚钦', 1, true], ['王楚钦', 1, false], ['松岛辉空', 0, true], ['佐藤瞳', 18, true], ['大藤沙月', 19, true]];
  for (const [name, idx, smart] of cases) {
    for (let d = 0; d < 3; d++) {
      let wins = 0, incomplete = 0, time = 0, pts = 0, rally = 0, aiErr = 0, pErr = 0, deuce = 0, longRally = 0;
      for (let i = 0; i < count; i++) {
        const r = simulateMatch(DATA.PLAYERS[idx], d, 7000 + i * 17 + idx * 101, { smart });
        if (r.winner === 'player') wins++;
        if (r.phase !== 'match_over') incomplete++;
        time += r.time; pts += r.points.length; rally += r.avgRally;
        aiErr += r.stats.aiErrors; pErr += r.stats.playerErrors;
        if (r.stats.deuce) deuce++; longRally = Math.max(longRally, r.stats.longestRally);
      }
      console.log(`${name.padEnd(5, '　')} smart=${smart ? 'Y' : 'N'} d${d}: 胜率 ${(wins / count * 100).toFixed(0).padStart(3)}%  未完 ${incomplete}  均时 ${(time / count).toFixed(0)}s  均回合 ${(rally / count).toFixed(1)}  均分 ${(pts / count).toFixed(1)}  失误 AI ${(aiErr / count).toFixed(1)} / 我 ${(pErr / count).toFixed(1)}  10平 ${deuce}  最长 ${longRally}`);
    }
  }
}

if (process.argv[1] && process.argv[1].endsWith('sim-bot.mjs')) main();
