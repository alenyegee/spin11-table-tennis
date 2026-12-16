/* SPIN 11 · 无渲染依赖的乒乓球物理 / 规则 / AI 引擎
 * 坐标：x = 横向（米，-0.7625 ~ 0.7625），y = 纵向（近端为负，远端为正），z = 相对台面的高度（米）。
 * 台面：2.74m × 1.525m；球网：高 0.1525m，两侧各出界 0.1525m；球直径 40mm。
 */
(function (root) {
  'use strict';

  const K = {
    L: 2.74, W: 1.525, HL: 1.37, HW: 0.7625,
    NET_H: 0.1525, NET_OVER: 0.1525, NET_HALF: 0.7625 + 0.1525,
    R: 0.02, G: 9.81, TABLE_H: 0.76, FLOOR: -0.76,
    MAGNUS: 0.00082, DRAG: 0.014, SPIN_DECAY: 0.22,
    RESTITUTION: 0.84, BOUNCE_FRICTION: 0.95,
    BOUNCE_SPIN_Y: 0.0010, BOUNCE_SPIN_X: 0.00055, SPIN_LOSS_BOUNCE: 0.76,
    STEP: 1 / 240
  };

  const SHOTS = {
    drive: { key: 'drive', name: '快攻', en: 'DRIVE', top: 42, side: 0, time: 0.47, glyph: '➤', color: '#d8ff4f' },
    loop: { key: 'loop', name: '上旋', en: 'TOPSPIN', top: 178, side: 0, time: 0.57, glyph: '↗', color: '#49dcff' },
    chop: { key: 'chop', name: '下旋', en: 'BACKSPIN', top: -168, side: 0, time: 0.75, glyph: '↘', color: '#78a8ff' },
    left: { key: 'left', name: '左侧旋', en: 'LEFT SPIN', top: 58, side: -205, time: 0.63, glyph: '↰', color: '#ff8ac7' },
    right: { key: 'right', name: '右侧旋', en: 'RIGHT SPIN', top: 58, side: 205, time: 0.63, glyph: '↱', color: '#ffa261' }
  };
  const SHOT_KEYS = ['drive', 'loop', 'chop', 'left', 'right'];
  const SPIN_KEYS = ['loop', 'chop', 'left', 'right'];
  const SKILLS = {
    wang: { key: 'wang', name: '王之爆冲', mode: 'rally', chance: 0.75, blockVsWang: true },
    jiang: { key: 'jiang', name: '将军拔剑', mode: 'rally', chance: 0.55, blockVsWang: false },
    hide: { key: 'hide', name: '遮挡发球', mode: 'serve', chance: 0.60, blockVsWang: true }
  };
  const SKILL_KEYS = ['wang', 'jiang', 'hide'];
  const SERVE_SPIN = {
    loop: { top: 138, side: 0 },
    chop: { top: -150, side: 0 },
    left: { top: 46, side: -190 },
    right: { top: 46, side: 190 }
  };

  // AI 战术权重：[drive, loop, chop, left, right]
  const STYLE_WEIGHTS = {
    attack: [0.36, 0.40, 0.02, 0.11, 0.11],
    spin: [0.08, 0.32, 0.20, 0.20, 0.20],
    control: [0.24, 0.22, 0.19, 0.175, 0.175],
    allround: [0.26, 0.28, 0.12, 0.17, 0.17],
    chop: [0.03, 0.18, 0.46, 0.17, 0.16]
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const other = (who) => (who === 'player' ? 'ai' : 'player');
  const sideOf = (y) => (y < 0 ? 'near' : 'far');

  function weightedIndex(weights, rng) {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i];
    let r = rng() * sum;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return weights.length - 1;
  }

  // ───────────────────────── 物理 ─────────────────────────
  function accel(vx, vy, vz, top, side) {
    const speed = Math.hypot(vx, vy, vz);
    const dirY = vy >= 0 ? 1 : -1;
    return {
      // 旋转方向与来球方向无关：上旋始终下扎并让球更往前窜，侧旋始终朝世界 +x 弯曲
      ax: K.MAGNUS * side * Math.abs(vy) - K.DRAG * speed * vx,
      ay: K.MAGNUS * top * vz * dirY - K.DRAG * speed * vy,
      az: -K.G - K.MAGNUS * top * Math.abs(vy) - K.DRAG * speed * vz
    };
  }

  function stepFree(s, dt) {
    const a = accel(s.vx, s.vy, s.vz, s.top, s.side);
    s.vx += a.ax * dt; s.vy += a.ay * dt; s.vz += a.az * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const decay = Math.exp(-K.SPIN_DECAY * dt);
    s.top *= decay; s.side *= decay;
  }

  function cloneState(s) {
    return { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, top: s.top, side: s.side };
  }

  function integrateFree(start, vel, top, side, T, n) {
    const s = { x: start.x, y: start.y, z: start.z, vx: vel.vx, vy: vel.vy, vz: vel.vz, top: top, side: side };
    const steps = n || 48;
    const dt = T / steps;
    for (let i = 0; i < steps; i++) stepFree(s, dt);
    return s;
  }

  // 迭代求解初速度，让球在 T 秒后落到目标点。含重力、马格努斯力与空气阻力。
  function solveLaunch(start, targetX, targetY, top, side, T) {
    let vx = (targetX - start.x) / T;
    let vy = (targetY - start.y) / T;
    let vz = (K.R - start.z + 0.5 * K.G * T * T) / T;
    for (let i = 0; i < 7; i++) {
      const e = integrateFree(start, { vx: vx, vy: vy, vz: vz }, top, side, T, 44);
      vx += (targetX - e.x) / T;
      vy += (targetY - e.y) / T;
      vz += (K.R - e.z) / T;
    }
    return { vx: vx, vy: vy, vz: vz };
  }

  function pathInfo(start, vel, top, side, dir, targetY) {
    const s = { x: start.x, y: start.y, z: start.z, vx: vel.vx, vy: vel.vy, vz: vel.vz, top: top, side: side };
    const dt = 0.004;
    let netZ = s.z;
    let netCrossed = false;
    let minAfter = 99;
    let bouncedBefore = false;
    let lastY = s.y;
    const dist = Math.abs(targetY - start.y);
    for (let i = 0; i < 800; i++) {
      const prevY = s.y;
      stepFree(s, dt);
      if (!netCrossed && ((prevY < 0 && s.y >= 0) || (prevY > 0 && s.y <= 0))) {
        const f = Math.abs(prevY) / (Math.abs(prevY - s.y) + 1e-9);
        netZ = lerp(s.z - (s.vz + 9.81 * dt) * dt * f, s.z, f);
        netCrossed = true;
      }
      if (dir * (s.y - start.y) > 0.06 && s.z < K.R - 0.004) { bouncedBefore = true; break; }
      if (netCrossed) minAfter = Math.min(minAfter, s.z);
      if (dir * (s.y - start.y) >= dist) break;
      lastY = s.y;
    }
    return { netZ: netZ, netCrossed: netCrossed, bouncedBefore: bouncedBefore, minAfter: minAfter };
  }

  // 生成一记合法击球（返回初速度、飞行时间），必要时抬高弧线越过球网。
  function makeShot(start, targetX, targetY, top, side, baseTime, opts) {
    opts = opts || {};
    const dir = targetY >= start.y ? 1 : -1;
    let T = baseTime;
    let vel = solveLaunch(start, targetX, targetY, top, side, T);
    let info = pathInfo(start, vel, top, side, dir, targetY);
    if (opts.skipClearance) return { vx: vel.vx, vy: vel.vy, vz: vel.vz, time: T, netZ: info.netZ, clearance: info.netZ };
    let tries = 0;
    while (tries < 7 && (info.netZ < K.NET_H + K.R + 0.022 || info.bouncedBefore)) {
      T += 0.045;
      vel = solveLaunch(start, targetX, targetY, top, side, T);
      info = pathInfo(start, vel, top, side, dir, targetY);
      tries++;
    }
    return { vx: vel.vx, vy: vel.vy, vz: vel.vz, time: T, netZ: info.netZ, clearance: info.netZ };
  }

  function bounceOnTable(s) {
    const dirY = s.vy >= 0 ? 1 : -1;
    s.z = K.R;
    s.vz = -s.vz * K.RESTITUTION;
    s.vx = (s.vx + s.side * K.BOUNCE_SPIN_X) * K.BOUNCE_FRICTION;
    s.vy = (s.vy + dirY * s.top * K.BOUNCE_SPIN_Y) * K.BOUNCE_FRICTION;
    s.top *= K.SPIN_LOSS_BOUNCE;
    s.side *= K.SPIN_LOSS_BOUNCE;
  }

  function netCollide(s, prevY, dt) {
    const dir = s.vy >= 0 ? 1 : -1;
    s.y = -dir * 0.007;
    s.vx *= 0.42;
    s.vy = dir * Math.max(0.28, Math.abs(s.vy) * 0.20);
    s.vz = Math.max(0.36, Math.abs(s.vz) * 0.28 + 0.22);
    s.top *= 0.28; s.side *= 0.28;
    return dir;
  }

  // 发球路径模拟：返回两次落台点与擦网情况。
  function simulateServe(start, vel, top, side) {
    const s = { x: start.x, y: start.y, z: start.z, vx: vel.vx, vy: vel.vy, vz: vel.vz, top: top, side: side };
    const dt = 0.006;
    let netTouch = false;
    const bounces = [];
    for (let i = 0; i < 700; i++) {
      const prev = { x: s.x, y: s.y, z: s.z };
      stepFree(s, dt);
      if ((prev.y < 0 && s.y >= 0) || (prev.y > 0 && s.y <= 0)) {
        const f = Math.abs(prev.y) / (Math.abs(prev.y - s.y) + 1e-9);
        const zc = lerp(prev.z, s.z, f);
        const xc = lerp(prev.x, s.x, f);
        if (zc <= K.NET_H + K.R && zc >= -0.04 && Math.abs(xc) <= K.NET_HALF + K.R) {
          netCollide(s, prev.y, dt);
          netTouch = true;
          continue;
        }
      }
      if (s.z <= K.R && s.vz < 0) {
        const onTable = Math.abs(s.x) <= K.HW && Math.abs(s.y) <= K.HL;
        if (!onTable) return { bounces: bounces, netTouch: netTouch, out: true };
        bounces.push({ x: s.x, y: s.y, side: sideOf(s.y) });
        bounceOnTable(s);
        if (bounces.length >= 2) return { bounces: bounces, netTouch: netTouch, out: false };
      }
      if (s.z < K.FLOOR) return { bounces: bounces, netTouch: netTouch, out: true };
    }
    return { bounces: bounces, netTouch: netTouch, out: true };
  }

  // 搜索一条发球：先落己方台面，再落对方台面；自动适配上/下/侧旋。
  function buildServe(opts) {
    const server = opts.server;
    const sgn = server === 'player' ? 1 : -1;
    const x0 = opts.x0 || 0;
    const y0 = -sgn * 1.31;
    const z0 = 0.265;
    const spin = SERVE_SPIN[opts.spin] || SERVE_SPIN.loop;
    const top = spin.top, side = spin.side;
    let best = null;
    const y1s = [];
    for (let i = 0; i < 27; i++) y1s.push(-0.90 + i * (0.58 / 26)); // 己方半台第一落点（镜像坐标）
    const t1s = [0.35, 0.385, 0.42];
    for (const t1 of t1s) {
      for (const y1m of y1s) {
        const y1 = sgn * y1m;
        const tgtX = opts.targetX, tgtY = opts.targetY;
        const vy0 = (y1 - y0) / t1;
        const vz0 = (K.R - z0 + 0.5 * K.G * t1 * t1) / t1;
        let vx0 = (tgtX - x0) / (t1 + 0.52);
        let sim = null;
        for (let corr = 0; corr < 3; corr++) {
          const start = { x: x0, y: y0, z: z0 };
          sim = simulateServe(start, { vx: vx0, vy: vy0, vz: vz0 }, top, side);
          if (sim.bounces.length >= 2 && corr < 2) {
            const errX = tgtX - sim.bounces[1].x;
            vx0 += errX * 0.9 / (t1 + 0.5);
          }
        }
        if (!sim || sim.bounces.length < 2) continue;
        const b0 = sim.bounces[0], b1 = sim.bounces[1];
        const ownSide = server === 'player' ? 'near' : 'far';
        const oppSide = server === 'player' ? 'far' : 'near';
        if (b0.side !== ownSide || b1.side !== oppSide) continue;
        const err = Math.abs(b1.x - opts.targetX) + Math.abs(b1.y - opts.targetY) * 1.15 + (sim.netTouch ? 0.45 : 0);
        if (!best || err < best.score) {
          best = {
            score: err, x: x0, y: y0, z: z0, vx: vx0, vy: vy0, vz: vz0,
            top: top, side: side, netTouch: sim.netTouch,
            bounces: sim.bounces, targetX: b1.x, targetY: b1.y, time: t1
          };
        }
      }
    }
    if (!best) {
      // 极端情况兜底：一记简单的上旋长球
      const y1 = sgn * -0.60, t1 = 0.38;
      best = {
        score: 99, x: x0, y: y0, z: z0, vx: (opts.targetX - x0) / 0.8, vy: (y1 - y0) / t1,
        vz: (K.R - z0 + 0.5 * K.G * t1 * t1) / t1, top: 138, side: 0, netTouch: false,
        bounces: [], targetX: opts.targetX, targetY: opts.targetY, time: t1
      };
    }
    return best;
  }

  // ───────────────────────── 对手 / 难度 ─────────────────────────
  function aiSpeedFor(diff, rating) {
    return [1.72, 2.08, 2.42][diff] * clamp(0.86 + (rating - 84) * 0.008, 0.88, 1.04);
  }

  function chooseAIShot(engine, incomingTop, incomingSide) {
    const style = engine.opponent.style || 'allround';
    let w = (STYLE_WEIGHTS[style] || STYLE_WEIGHTS.allround).slice();
    const easy = engine.difficulty === 0, hard = engine.difficulty === 2;
    if (incomingTop < -42) {
      // 下旋来球：减少硬怼快攻，增加拉起 / 回搓 / 侧旋
      w[0] *= 0.18; w[1] *= 1.32; w[2] *= 1.18; w[3] *= 1.05; w[4] *= 1.05;
    } else if (incomingTop > 58) {
      w[0] *= hard ? 1.20 : 0.92;
      w[2] *= easy ? 0.70 : 1.0;
      w[1] *= 1.02;
    }
    if (Math.abs(incomingSide) > 110) {
      w[0] *= easy ? 0.75 : 0.92;
      w[2] *= 1.1;
    }
    if (hard) { w[0] *= 1.18; w[1] *= 1.08; w[2] *= 0.84; }
    if (easy) { w[0] *= 0.80; w[1] *= 1.05; w[2] *= 1.10; }
    return SHOT_KEYS[weightedIndex(w, engine.rng)];
  }

  // ───────────────────────── 比赛引擎 ─────────────────────────
  class Match {
    constructor(options) {
      options = options || {};
      if (!options.opponent) throw new Error('opponent is required');
      this.opponent = options.opponent;
      this.difficulty = clamp(options.difficulty == null ? 1 : options.difficulty | 0, 0, 2);
      this.rng = options.rng || Math.random;
      this.firstServer = options.firstServer || (this.rng() < 0.5 ? 'player' : 'ai');
      this.scores = { player: 0, ai: 0 };
      this.server = this.firstServer;
      this.phase = 'idle';
      this.clock = 0;
      this.phaseTimer = 0;
      this.events = [];
      this.ball = null;
      this.player = { x: 0, y: -1.62, hitY: -1.2 };
      this.ai = { x: 0, y: 1.62, hitY: 1.2 };
      this.pendingShot = null;
      this.pendingTime = 0;
      this.rallyHits = 0;
      this.totalHits = 0;
      this.lastLanding = null;
      this.incomingSpin = null;
      this.matchWinner = null;
      this.skills = { wang: { used: false }, jiang: { used: false }, hide: { used: false } };
      this.stats = {
        points: 0, playerPoints: 0, aiPoints: 0, longestRally: 0,
        playerWinners: 0, aiWinners: 0, playerErrors: 0, aiErrors: 0,
        aces: 0, lets: 0, deuce: false
      };
      this.startPoint();
    }

    emit(type, data) {
      this.events.push(Object.assign({ type: type, clock: this.clock }, data || {}));
    }

    drainEvents() {
      return this.events.splice(0, this.events.length);
    }

    serverFor(total) {
      if (total < 20) return Math.floor(total / 2) % 2 === 0 ? this.firstServer : other(this.firstServer);
      return total % 2 === 0 ? this.firstServer : other(this.firstServer);
    }

    setupServe(server, isLet) {
      this.server = server;
      this.phase = server === 'player' ? 'serve_wait' : 'ai_serve_wait';
      this.phaseTimer = server === 'ai' ? 0.82 + this.rng() * 0.22 : 0;
      this.ball = null;
      this.pendingShot = null;
      this.pendingTime = 0;
      this.lastLanding = null;
      this.incomingSpin = null;
      this.rallyHits = 0;
      this.player.hitY = -1.20;
      this.ai.hitY = 1.20;
      this.player.y = -1.62;
      this.ai.y = 1.62;
      this.emit('newPoint', {
        server: server, let: !!isLet,
        scores: { player: this.scores.player, ai: this.scores.ai }
      });
    }

    startPoint() {
      const total = this.scores.player + this.scores.ai;
      this.setupServe(this.serverFor(total), false);
    }

    get gamePoint() {
      const p = this.scores.player, a = this.scores.ai;
      if (p >= 10 && p > a) return 'player';
      if (a >= 10 && a > p) return 'ai';
      return null;
    }

    isDeuce() {
      return this.scores.player >= 10 && this.scores.ai >= 10;
    }

    nudgePlayer(dx) {
      this.player.x = clamp(this.player.x + dx, -0.60, 0.60);
    }

    // 玩家技能：每场每个技能各限一次；“班门弄斧”规则只在面对王楚钦时生效。
    isSkillBlocked(key) {
      const cfg = SKILLS[key];
      return !!(cfg && cfg.blockVsWang && this.opponent && this.opponent.id === 'wangcq');
    }

    canUseSkill(key) {
      const cfg = SKILLS[key];
      if (!cfg) return false;
      if (this.isSkillBlocked(key)) return false;
      if (this.skills[key].used) return false;
      if (this.phase === 'match_over') return false;
      if (cfg.mode === 'serve') return this.phase === 'serve_wait' && this.server === 'player';
      return this.phase === 'rally' && !!this.ball && !this.ball.dead && this.ball.lastHit === 'ai';
    }

    useSkill(key) {
      const cfg = SKILLS[key];
      if (!cfg) return { ok: false, reason: 'unknown' };
      if (this.isSkillBlocked(key)) return { ok: false, reason: 'blocked' };
      if (this.skills[key].used) return { ok: false, reason: 'used' };
      if (!this.canUseSkill(key)) return { ok: false, reason: 'not_now' };
      const rng = this.rng;
      const roll = rng();
      const success = roll < cfg.chance;
      this.skills[key].used = true;
      this.pendingShot = null;
      this.pendingTime = 0;

      if (key === 'hide') {
        if (success) {
          this.emit('skill', { key: key, name: cfg.name, by: 'player', success: true, outcome: 'score' });
          this.awardPoint('player', 'skill_ace');
          return { ok: true, key: key, success: true, outcome: 'score' };
        }
        // 未直接得分：对手识破，接回普通发球，回合继续。
        this.emit('skill', { key: key, name: cfg.name, by: 'player', success: false, outcome: 'continue' });
        this.servePlayer('loop');
        return { ok: true, key: key, success: false, outcome: 'continue' };
      }

      if (key === 'wang') {
        if (this.ball) this.ball.lastHit = 'player';
        if (success) {
          this.emit('skill', { key: key, name: cfg.name, by: 'player', success: true, outcome: 'score' });
          if (this.ball) { this.ball.vx = 3.2; this.ball.vy = 11.5; this.ball.vz = 0.7; }
          this.awardPoint('player', 'skill_blast');
          return { ok: true, key: key, success: true, outcome: 'score' };
        }
        if (this.ball) { this.ball.lastError = 'out'; }
        this.emit('skill', { key: key, name: cfg.name, by: 'player', success: false, outcome: 'out' });
        this.awardPoint('ai', 'skill_blast_out');
        return { ok: true, key: key, success: false, outcome: 'out' };
      }

      // 将军拔剑：55% 直接得分；未命中时被对手防回，回合继续（不会直接送分）。
      if (success) {
        this.emit('skill', { key: key, name: cfg.name, by: 'player', success: true, outcome: 'score' });
        if (this.ball) { this.ball.vx = 2.4; this.ball.vy = 10.2; this.ball.vz = 0.55; }
        this.awardPoint('player', 'skill_sword');
        return { ok: true, key: key, success: true, outcome: 'score' };
      }
      this.emit('skill', { key: key, name: cfg.name, by: 'player', success: false, outcome: 'continue' });
      const sideAim = this.ai.x >= 0 ? -1 : 1;
      const tx = sideAim * (0.32 + rng() * 0.24);
      const ty = 0.56 + rng() * 0.24;
      this.executeShot('player', 'loop', tx, ty, 0.66, null);
      return { ok: true, key: key, success: false, outcome: 'continue' };
    }

    // 玩家发球：type 为上旋/下旋/左侧旋/右侧旋对应的击球类型（loop / chop / left / right）
    servePlayer(spinType) {
      if (this.phase !== 'serve_wait' || !SPIN_KEYS.includes(spinType)) {
        return { ok: false, reason: 'not_your_serve' };
      }
      const rng = this.rng;
      const toLeft = this.player.x <= 0;
      let tx, ty;
      if (spinType === 'chop') {
        tx = (rng() < 0.5 ? -1 : 1) * (0.12 + rng() * 0.24);
        ty = 0.34 + rng() * 0.12;
      } else if (spinType === 'loop') {
        tx = (toLeft ? -1 : 1) * (0.20 + rng() * 0.22);
        ty = 0.74 + rng() * 0.12;
      } else if (spinType === 'left') {
        tx = -(0.26 + rng() * 0.18);
        ty = 0.52 + rng() * 0.16;
      } else {
        tx = (0.26 + rng() * 0.18);
        ty = 0.52 + rng() * 0.16;
      }
      const x0 = clamp(this.player.x * 0.64, -0.36, 0.36);
      const s = buildServe({ server: 'player', spin: spinType, x0: x0, targetX: tx, targetY: ty });
      this.ball = {
        x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, top: s.top, side: s.side,
        lastHit: 'player', isServe: true, serveOwnBounced: false, serveLanded: false,
        validBounce: false, netTouch: false, targetX: s.targetX, targetY: s.targetY,
        lastShot: spinType, age: 0, sinceHit: 0, dead: false, lastQuality: 1, lastError: null
      };
      this.phase = 'rally';
      this.pendingShot = null;
      this.pendingTime = 0;
      this.rallyHits = 1;
      this.emit('serve', { by: 'player', shot: spinType, top: s.top, side: s.side, x: s.x, y: s.y, z: s.z });
      return { ok: true, target: { x: s.targetX, y: s.targetY } };
    }

    performAIServe() {
      const rng = this.rng;
      const spins = ['loop', 'chop', 'left', 'right'];
      const spinType = spins[weightedIndex([0.34, 0.23, 0.21, 0.22], rng)];
      let ty;
      const r = rng();
      if (r < 0.24) ty = 0.31 + rng() * 0.08;
      else if (r < 0.62) ty = 0.49 + rng() * 0.11;
      else ty = 0.70 + rng() * 0.13;
      let side = this.player.x >= 0 ? -1 : 1;
      if (this.difficulty === 0 && rng() < 0.35) side = 0;
      const spread = [0.22, 0.32, 0.43][this.difficulty];
      const tx = side * (0.12 + rng() * spread);
      const x0 = clamp(this.ai.x * 0.64, -0.36, 0.36);
      const s = buildServe({ server: 'ai', spin: spinType, x0: x0, targetX: tx, targetY: -ty });
      this.ball = {
        x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, top: s.top, side: s.side,
        lastHit: 'ai', isServe: true, serveOwnBounced: false, serveLanded: false,
        validBounce: false, netTouch: false, targetX: s.targetX, targetY: s.targetY,
        lastShot: spinType, age: 0, sinceHit: 0, dead: false, lastQuality: 1, lastError: null
      };
      this.phase = 'rally';
      this.rallyHits = 1;
      this.pendingShot = null;
      this.pendingTime = 0;
      this.emit('serve', { by: 'ai', shot: spinType, top: s.top, side: s.side, x: s.x, y: s.y, z: s.z });
    }

    other(who) { return other(who); }

    // 玩家点击球路按钮
    playerShoot(type) {
      if (!SHOT_KEYS.includes(type)) return { ok: false, reason: 'unknown' };
      if (this.phase === 'serve_wait') {
        if (type === 'drive') return { ok: false, reason: 'choose_spin' };
        return this.servePlayer(type);
      }
      if (this.phase !== 'rally' || !this.ball) return { ok: false, reason: 'not_now' };
      const b = this.ball;
      if (b.lastHit !== 'ai') return { ok: false, reason: 'wait_for_opponent' };
      if (b.validBounce) {
        if (b.vy < 0 && b.y <= this.player.hitY + 0.34 && b.y > this.player.hitY - 0.42 &&
            b.z >= K.R * 0.55 && b.z <= 1.45) {
          this.playerHit(type);
          return { ok: true, action: 'hit' };
        }
        if (b.y <= this.player.hitY - 0.42) return { ok: false, reason: 'too_late' };
      }
      this.pendingShot = type;
      this.pendingTime = 1.7;
      this.emit('buffer', { shot: type });
      return { ok: true, action: 'buffer' };
    }

    playerHit(type) {
      const b = this.ball;
      if (!b || this.phase !== 'rally') return;
      const diff = this.difficulty;
      const incTop = b.top, incSide = b.side;
      let risk = [0.040, 0.050, 0.055][diff] + (b.returnPressure || 0);
      let bad = false;
      if (incTop < -45 && type === 'drive') {
        risk += [0.14, 0.30, 0.44][diff]; bad = true;
      } else if (incTop > 58 && type === 'chop') {
        risk += [0.012, 0.055, 0.10][diff]; bad = true;
      } else if (incTop > 58 && type === 'drive') {
        risk += [0, 0.03, 0.07][diff];
      }
      if (incTop < -45 && type === 'loop') risk -= [0.003, 0.010, 0.014][diff];
      if (Math.abs(incSide) > 110) risk += [0.004, 0.016, 0.032][diff];
      // 长回合消耗：来回越多，落点与旋转波动越大，避免一球打上一分钟
      risk *= 1 + Math.max(0, this.rallyHits - 4) * 0.12;
      risk = clamp(risk, 0.002, 0.85);
      const quality = clamp(bad ? 0.42 - risk * 0.2 : 0.97 - risk - Math.abs(incSide) / 1700, 0.08, 1);
      let errorMode = null;
      if (this.rng() < risk) {
        errorMode = (incTop < -45 && type === 'drive') ? 'net' : (this.rng() < 0.46 ? 'net' : 'out');
      }
      // 落点：优先打向对手站位相反的一侧
      let sideAim = -Math.sign(this.ai.x || (this.rng() < 0.5 ? -1 : 1));
      if (this.rng() < 0.18) sideAim *= 0.18;
      const xr = this.rng();
      let targetX = sideAim * (0.31 + xr * 0.27);
      let targetY;
      if (type === 'drive') targetY = 0.84 + this.rng() * 0.25;
      else if (type === 'loop') targetY = 0.73 + this.rng() * 0.29;
      else if (type === 'chop') targetY = 0.44 + this.rng() * 0.28;
      else targetY = 0.61 + this.rng() * 0.34;
      this.executeShot('player', type, targetX, targetY, quality, errorMode);
      this.emit('playerErrorRisk', { risk: risk, bad: bad });
    }

    aiAttemptHit() {
      const b = this.ball;
      if (!b || this.phase !== 'rally') return;
      const incTop = b.top, incSide = b.side;
      this.incomingSpin = { top: incTop, side: incSide };
      const reach = 0.30 + [0.05, 0.07, 0.09][this.difficulty] + (this.opponent.rating - 90) * 0.004;
      if (Math.abs(this.ai.x - b.x) > reach) {
        this.emit('aiMiss', { gap: Math.abs(this.ai.x - b.x) });
        this.awardPointForLastHitter('ai_out_of_reach');
        return;
      }
      const diff = this.difficulty;
      const shot = chooseAIShot(this, incTop, incSide);
      let err = [0.105, 0.105, 0.075][diff] + (93 - this.opponent.rating) * 0.0028;
      const style = this.opponent.style;
      if (style === 'attack') err += 0.014;
      if (style === 'control') err -= 0.016;
      if (style === 'chop') err += 0.006;
      err -= clamp((b.lastQuality || 0.8) - 0.75, 0, 0.2) * 0.035;
      err += Math.min(0.016, Math.abs(incTop) / 180 * [0.003, 0.007, 0.011][diff]);
      if (Math.abs(incSide) > 100) err += [0.003, 0.010, 0.020][diff];
      if (incTop < -42 && shot === 'drive') err += 0.035;
      err *= 1 + Math.max(0, this.rallyHits - 4) * 0.12;
      err = clamp(err, 0.028, 0.40);
      let errorMode = null;
      const rolled = this.rng();
      if (rolled < err) {
        errorMode = (incTop < -42 && shot === 'drive') ? 'net' : (this.rng() < 0.5 ? 'net' : 'out');
      }
      // 落点：压反手 / 追身，根据难度逼近边线
      const away = this.player.x >= 0 ? -1 : 1;
      let side = away;
      const centreChance = [0.35, 0.22, 0.12][diff];
      if (this.rng() < centreChance) side *= 0.2;
      const spread = [0.26, 0.34, 0.41][diff] + (this.opponent.rating - 85) * 0.003;
      const yType = {
        drive: [0.84, 1.11], loop: [0.72, 1.05], chop: [0.42, 0.74],
        left: [0.58, 0.98], right: [0.58, 0.98]
      }[shot];
      let targetY = -(yType[0] + this.rng() * (yType[1] - yType[0]));
      let targetX = side * (0.24 + this.rng() * clamp(spread, 0.2, 0.48));
      targetX = clamp(targetX, -0.64, 0.64);
      this.executeShot('ai', shot, targetX, targetY, errorMode ? 0 : 0.9, errorMode);
    }

    // 执行击球：hitter 击球，落点在对方半台（或由 errorMode 指定失误）
    executeShot(hitter, type, targetX, targetY, quality, errorMode) {
      const b = this.ball;
      if (!b) return;
      const cfg = SHOTS[type];
      const start = { x: b.x, y: b.y, z: b.z };
      const dir = hitter === 'player' ? 1 : -1;
      const rng = this.rng;
      let top = cfg.top * (0.92 + rng() * 0.16);
      let side = cfg.side * (0.92 + rng() * 0.16);
      let time = cfg.time * (0.97 + rng() * 0.06);
      let finalX = targetX, finalY = targetY;
      let shot;
      let errorKind = errorMode || null;
      if (errorMode === 'net') {
        finalX = clamp(b.x + (rng() - 0.5) * 0.18, -0.45, 0.45);
        finalY = dir * (0.12 + rng() * 0.10);
        top = cfg.top * 0.45; side = cfg.side * 0.35;
        shot = makeShot(start, finalX, finalY, top, side, 0.285, { skipClearance: true });
      } else if (errorMode === 'out') {
        if (rng() < 0.5) {
          finalX = (rng() < 0.5 ? -1 : 1) * (K.HW + 0.10 + rng() * 0.16);
          finalY = dir * (0.60 + rng() * 0.36);
        } else {
          finalX = clamp(targetX * 0.72 + (rng() - 0.5) * 0.2, -0.63, 0.63);
          finalY = dir * (K.HL + 0.10 + rng() * 0.18);
        }
        shot = makeShot(start, finalX, finalY, top, side, time);
      } else {
        shot = makeShot(start, finalX, finalY, top, side, time);
        // 个别极限旋转球被物理抬弧后时间变长，保持球速合理
        if (shot.time > time + 0.16) { top *= 0.8; side *= 0.8; }
      }
      b.vx = shot.vx; b.vy = shot.vy; b.vz = shot.vz; b.top = top; b.side = side;
      b.validBounce = false; b.isServe = false; b.netTouch = false;
      b.serveOwnBounced = false; b.serveLanded = false;
      b.lastHit = hitter; b.lastShot = type; b.lastQuality = quality;
      b.lastError = errorMode || null;
      b.targetX = finalX; b.targetY = finalY; b.bounces = 0; b.sinceHit = 0;
      b.lastFlightTime = shot.time;
      b.lastClearance = shot.clearance;
      b.returnPressure = 0;
      if (hitter === 'ai' && !errorMode) {
        const depth = clamp((Math.abs(finalY) - 0.50) / 0.52, 0, 1);
        const corner = clamp((Math.abs(finalX) - 0.20) / 0.38, 0, 1);
        const attackBonus = (type === 'drive' || type === 'loop') ? 0.004 : 0;
        b.returnPressure = [0.016, 0.025, 0.028][this.difficulty]
          + depth * [0.022, 0.030, 0.035][this.difficulty]
          + corner * [0.012, 0.018, 0.022][this.difficulty]
          + attackBonus + (this.opponent.rating - 88) * 0.0008;
      }
      this.pendingShot = null; this.pendingTime = 0;
      this.rallyHits++;
      this.emit('hit', {
        by: hitter, shot: type, top: top, side: side, quality: quality,
        error: errorMode || null, x: b.x, y: b.y, z: b.z,
        targetX: finalX, targetY: finalY, time: shot.time,
        speed: Math.hypot(b.vx, b.vy, b.vz)
      });
      if (hitter === 'player' && errorMode) {
        // UI 会在得分事件里揭示结果，这里仅记录
      }
    }

    awardPointForLastHitter(reason) {
      const b = this.ball;
      if (!b) return;
      if (b.validBounce) this.awardPoint(b.lastHit, reason || 'unreturned');
      else if (b.isServe) this.awardPoint(other(b.lastHit), 'serve_fault');
      else this.awardPoint(other(b.lastHit), reason || 'missed_table');
    }

    fault(loser, reason) {
      this.awardPoint(other(loser), 'fault_' + reason);
    }

    awardPoint(winner, reason) {
      if (this.phase === 'point_over' || this.phase === 'match_over' || this.phase === 'let_wait') return;
      const b = this.ball;
      const lastHitter = b ? b.lastHit : null;
      const loser = other(winner);
      if (winner === 'player') this.scores.player++;
      else this.scores.ai++;
      this.stats.points++;
      if (winner === 'player') this.stats.playerPoints++; else this.stats.aiPoints++;
      this.stats.longestRally = Math.max(this.stats.longestRally, this.rallyHits);
      this.totalHits += this.rallyHits;
      const skillScore = reason === 'skill_ace' || reason === 'skill_blast' || reason === 'skill_sword';
      if (winner === 'player' && (lastHitter === 'ai' || skillScore)) this.stats.playerWinners++;
      if (winner === 'ai' && lastHitter === 'ai') this.stats.aiWinners++;
      if (winner === 'player' && lastHitter === 'player' && this.rallyHits <= 1) this.stats.aces++;
      if (winner === 'player' && reason === 'skill_ace') this.stats.aces++;
      if (winner === 'ai' && lastHitter === 'player') this.stats.playerErrors++;
      if (winner === 'player' && lastHitter === 'ai' && b && b.lastError) this.stats.aiErrors++;
      if (this.scores.player >= 10 && this.scores.ai >= 10) this.stats.deuce = true;
      const p = this.scores.player, a = this.scores.ai;
      const over = (p >= 11 || a >= 11) && Math.abs(p - a) >= 2;
      if (b) b.dead = true;
      this.pendingShot = null; this.pendingTime = 0;
      this.emit('point', {
        winner: winner, loser: loser, reason: reason, lastHitter: lastHitter,
        scores: { player: p, ai: a }, rallyHits: this.rallyHits,
        gamePoint: this.gamePoint, deuce: this.isDeuce()
      });
      if (over) {
        this.matchWinner = winner;
        this.phase = 'match_over';
        this.phaseTimer = 0;
        this.emit('matchOver', {
          winner: winner, scores: { player: p, ai: a }, stats: Object.assign({}, this.stats)
        });
      } else {
        this.phase = 'point_over';
        this.phaseTimer = 1.08;
      }
    }

    letServe() {
      this.stats.lets++;
      this.phase = 'let_wait';
      this.phaseTimer = 1.0;
      this.pendingShot = null; this.pendingTime = 0;
      if (this.ball) { this.ball.dead = true; this.ball.netTouch = true; }
      this.emit('let', { server: this.server, scores: { player: this.scores.player, ai: this.scores.ai } });
    }

    handleTableBounce(side) {
      const b = this.ball;
      if (!b) return;
      if (b.validBounce) {
        // 对手没有在第二跳之前接到球
        this.awardPoint(b.lastHit, 'unreturned');
        return;
      }
      if (b.isServe) {
        const serverSide = b.lastHit === 'player' ? 'near' : 'far';
        if (side === serverSide) {
          if (!b.serveOwnBounced) {
            b.serveOwnBounced = true;
            return;
          }
          this.fault(b.lastHit, 'serve_own_double');
          return;
        }
        if (!b.serveOwnBounced) {
          this.fault(b.lastHit, 'serve_wrong_bounce');
          return;
        }
        b.serveLanded = true;
        b.validBounce = true;
        this.lastLanding = {
          x: b.x, y: b.y, side: side, kind: 'serve', top: b.top, sideSpin: b.side,
          time: this.clock, netTouch: b.netTouch
        };
        this.emit('validLanding', { x: b.x, y: b.y, side: side, kind: 'serve', top: b.top, sideSpin: b.side });
        if (b.netTouch) { this.letServe(); return; }
        this.registerValidLanding();
        return;
      }
      const targetSide = b.lastHit === 'player' ? 'far' : 'near';
      if (side !== targetSide) {
        this.fault(b.lastHit, 'own_side');
        return;
      }
      b.validBounce = true;
      this.lastLanding = {
        x: b.x, y: b.y, side: side, kind: 'rally', top: b.top, sideSpin: b.side,
        time: this.clock, netTouch: b.netTouch
      };
      this.emit('validLanding', { x: b.x, y: b.y, side: side, kind: 'rally', top: b.top, sideSpin: b.side });
      this.registerValidLanding();
    }

    registerValidLanding() {
      const b = this.ball;
      if (!b) return;
      if (b.lastHit === 'player') {
        const advance = clamp(Math.abs(b.vy) * 0.11, 0.055, 0.30);
        this.ai.hitY = clamp(b.y + advance, 0.02, 1.58);
        this.ai.y = this.ai.hitY;
      } else {
        const advance = clamp(Math.abs(b.vy) * 0.11, 0.055, 0.30);
        this.player.hitY = clamp(b.y - advance, -1.58, -0.02);
        this.player.y = this.player.hitY;
      }
    }

    stepPhysics(dt) {
      const b = this.ball;
      if (!b) return;
      const prev = { x: b.x, y: b.y, z: b.z };
      b.age += dt; b.sinceHit += dt;
      if (b.netCool > 0) b.netCool -= dt;
      stepFree(b, dt);
      // 球网：检测穿越 y=0 且高度不足
      if ((!(b.netCool > 0)) && ((prev.y < 0 && b.y >= 0) || (prev.y > 0 && b.y <= 0))) {
        const f = Math.abs(prev.y) / (Math.abs(prev.y - b.y) + 1e-9);
        const xc = lerp(prev.x, b.x, f);
        const zc = lerp(prev.z, b.z, f);
        if (Math.abs(xc) <= K.NET_HALF + K.R && zc <= K.NET_H + K.R && zc >= -0.05) {
          const dir = netCollide(b, prev.y, dt);
          b.netTouch = true;
          b.netCool = 0.24;
          this.emit('net', { x: b.x, y: 0, z: Math.max(0, zc), dir: dir });
        }
      }
      if (b.z <= K.R && b.vz < 0) {
        const onTable = Math.abs(b.x) <= K.HW && Math.abs(b.y) <= K.HL;
        if (onTable) {
          const side = sideOf(b.y);
          const speed = Math.hypot(b.vx, b.vy, b.vz);
          bounceOnTable(b);
          b.bounces = (b.bounces || 0) + 1;
          this.emit('bounce', { x: b.x, y: b.y, side: side, speed: speed, top: b.top, sideSpin: b.side });
          this.handleTableBounce(side);
        } else {
          this.awardPointForLastHitter(b.validBounce ? 'unreturned' : 'missed_table');
        }
      }
    }

    stepDeadBall(dt) {
      const b = this.ball;
      if (!b) return;
      let left = dt;
      while (left > 0) {
        const h = Math.min(left, 1 / 120);
        left -= h;
        b.age += h;
        stepFree(b, h);
        const floor = K.FLOOR + K.R;
        if (b.z <= floor && b.vz < 0) {
          b.z = floor;
          b.vz = -b.vz * 0.52;
          b.vx *= 0.78; b.vy *= 0.78;
          if (b.vz < 0.35) { b.vz = 0; b.vx *= 0.85; b.vy *= 0.85; }
          b.top *= 0.5; b.side *= 0.5;
        }
        // 地面摩擦：让球停住
        if (b.z <= floor + 0.001) {
          b.vx *= Math.exp(-2.2 * h); b.vy *= Math.exp(-2.2 * h);
        }
      }
    }

    update(dt) {
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.05);
      this.clock += dt;
      if (this.phase === 'idle') return;
      if (this.phase === 'match_over') { this.stepDeadBall(dt); return; }
      if (this.phase === 'point_over') {
        this.phaseTimer -= dt;
        this.stepDeadBall(dt);
        if (this.phaseTimer <= 0) this.startPoint();
        return;
      }
      if (this.phase === 'let_wait') {
        this.phaseTimer -= dt;
        this.stepDeadBall(dt);
        if (this.phaseTimer <= 0) this.setupServe(this.server, true);
        return;
      }
      if (this.phase === 'ai_serve_wait') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) this.performAIServe();
        return;
      }
      if (this.phase === 'serve_wait') return;

      // rally
      this.pendingTime -= dt;
      if (this.pendingShot && this.pendingTime <= 0) {
        this.pendingShot = null;
        this.emit('bufferExpired', {});
      }
      const b = this.ball;
      if (!b) return;
      const sub = Math.max(1, Math.ceil(dt / K.STEP));
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        if (this.phase !== 'rally' || !this.ball) break;
        const bb = this.ball;
        // 自动跟球：朝这一拍的预计落点横向移动
        if (bb.lastHit === 'player') {
          const tx = clamp(bb.targetX, -0.58, 0.58);
          const sp = aiSpeedFor(this.difficulty, this.opponent.rating) * h;
          this.ai.x += clamp(tx - this.ai.x, -sp, sp);
        } else if (bb.lastHit === 'ai') {
          const tx = clamp(bb.targetX, -0.58, 0.58);
          const sp = 2.65 * h;
          this.player.x += clamp(tx - this.player.x, -sp, sp);
        }
        this.stepPhysics(h);
        if (this.phase !== 'rally' || !this.ball) break;
        const nb = this.ball;
        // 玩家提前预点：球落台且到击球线时自动出手
        if (nb.lastHit === 'ai' && nb.validBounce && this.pendingShot) {
          if (nb.vy < 0 && nb.y <= this.player.hitY && nb.y > this.player.hitY - 0.55 &&
              nb.z >= K.R * 0.5 && nb.z <= 1.55) {
            const shot = this.pendingShot;
            this.playerHit(shot);
            continue;
          }
        }
        // 对手自动击球
        if (nb.lastHit === 'player' && nb.validBounce) {
          if (nb.vy > 0 && nb.y >= this.ai.hitY && nb.y < this.ai.hitY + 0.45 &&
              nb.z >= K.R * 0.5 && nb.z <= 1.6) {
            this.aiAttemptHit();
            continue;
          }
        }
      }
    }

    // 供 UI / 测试读取的来球建议
    getReturnAdvice() {
      const b = this.ball;
      if (this.phase === 'serve_wait') {
        return { text: '你的发球 · 选一种旋转', kind: 'serve', incomingTop: 0, incomingSide: 0, good: [] };
      }
      if (this.phase === 'ai_serve_wait' || (this.phase === 'rally' && b && b.lastHit === 'player' && !b.validBounce)) {
        return { text: '对手发球 · 盯住落台再出手', kind: 'wait', incomingTop: 0, incomingSide: 0, good: [] };
      }
      if (this.phase === 'rally' && b && b.lastHit === 'ai') {
        const top = b.top, side = b.side;
        let label, good;
        if (top < -45) { label = '下旋 ↓'; good = ['loop', 'chop', 'left', 'right']; }
        else if (top > 58) { label = Math.abs(side) > 95 ? '侧上旋 ↯' : '上旋 ↑'; good = ['loop', 'left', 'right']; }
        else if (Math.abs(side) > 95) { label = '侧旋 ↯'; good = ['loop', 'drive', 'left', 'right']; }
        else { label = '不转球 ·'; good = ['drive', 'loop', 'chop', 'left', 'right']; }
        const risky = [];
        if (top < -45) risky.push('drive');
        if (top > 58) risky.push('chop');
        return {
          text: '来球：' + label + ' · 看准旋转再回击', kind: 'incoming',
          incomingTop: top, incomingSide: side, good: good, risky: risky
        };
      }
      if (this.phase === 'rally') return { text: '球在飞 · 准备下一拍', kind: 'flying', incomingTop: 0, incomingSide: 0, good: [] };
      if (this.phase === 'let_wait') return { text: '擦网重发', kind: 'wait', incomingTop: 0, incomingSide: 0, good: [] };
      return { text: '这一分结束了', kind: 'wait', incomingTop: 0, incomingSide: 0, good: [] };
    }
  }

  function createMatch(options) {
    return new Match(options);
  }

  const API = {
    createMatch: createMatch, Match: Match, K: K, SHOTS: SHOTS, SHOT_KEYS: SHOT_KEYS,
    SPIN_KEYS: SPIN_KEYS, SKILLS: SKILLS, SKILL_KEYS: SKILL_KEYS, SERVE_SPIN: SERVE_SPIN, STYLE_WEIGHTS: STYLE_WEIGHTS,
    // 测试与可视化辅助
    _physics: { accel, stepFree, solveLaunch, pathInfo, makeShot, simulateServe, buildServe, bounceOnTable, integrateFree }
  };

  root.TTEngine = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
