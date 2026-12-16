/* SPIN 11 · 旋球十一 — 界面 / 抽卡 / UR 秀 / 音效 / 比赛循环 */
(function () {
  'use strict';

  var DATA = window.TTData;
  var E = window.TTEngine;
  var R = window.SpinRender;
  var K = E.K;
  var app = document.getElementById('app');

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function setText(el, v) { if (el && el.textContent !== String(v)) el.textContent = String(v); }
  function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ } }
  function storeGet(key, fallback) { try { var raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch (e) { return fallback; } }
  function storeSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ } }

  var state = {
    screen: 'home', difficulty: 1, soundOn: true,
    rosterGender: 'M', rosterSelectedId: 'sora',
    drawCards: [], drawRevealed: false, drawPick: -1, drawToken: 0,
    opponent: null, match: null, paused: false, pauseOpen: false,
    matchOverShown: false, matchToken: 0,
    career: { played: 0, wins: [], bestRally: 0 },
    howTab: 'control', howReturnFocus: null
  };

  // ═════════════════════════ 音效（全部由 WebAudio 实时合成，无外部音频） ═════════════════════════
  var Sound = {
    ctx: null, master: null, on: true, noiseBuf: null,
    ensure: function () {
      if (!this.on) return null;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.5;
          this.master.connect(this.ctx.destination);
        } catch (e) { this.ctx = null; return null; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* ignore */ } }
      return this.ctx;
    },
    tone: function (freq, dur, type, gain, slide, delay) {
      if (!this.on) return;
      var ctx = this.ensure(); if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.05), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    },
    noise: function (dur, gain, freq, q, delay, type) {
      if (!this.on) return;
      var ctx = this.ensure(); if (!ctx) return;
      if (!this.noiseBuf) {
        var len = Math.floor(ctx.sampleRate * 1.0);
        this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = this.noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      var f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq || 1200, t0); f.Q.value = q || 1;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.05), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.04);
    },
    play: function (name, opts) {
      if (!this.on) return;
      opts = opts || {};
      var i, notes;
      if (name === 'click') {
        this.tone(640, 0.035, 'triangle', 0.032);
        this.tone(960, 0.028, 'sine', 0.018, null, 0.018);
      } else if (name === 'tick') {
        this.tone(820, 0.022, 'sine', 0.024);
      } else if (name === 'flip') {
        this.noise(0.10, 0.065, 2300, 1.1);
        this.tone(280, 0.13, 'sine', 0.065, 600);
        this.tone(580, 0.12, 'triangle', 0.03, 880, 0.09);
      } else if (name === 'rarity') {
        var r = opts.rarity || 'SR';
        if (r === 'SR') {
          notes = [523.25, 659.25, 783.99];
          for (i = 0; i < notes.length; i++) this.tone(notes[i], 0.3, 'sine', 0.055, null, i * 0.07);
          this.noise(0.28, 0.025, 4800, 0.8, 0.02);
        } else if (r === 'SSR') {
          notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
          for (i = 0; i < notes.length; i++) this.tone(notes[i], 0.4, 'triangle', 0.048, null, i * 0.065);
          this.tone(1568, 0.36, 'sine', 0.024, null, 0.38);
          this.noise(0.5, 0.036, 5200, 0.8);
        } else {
          this.tone(68, 0.9, 'sine', 0.16, 36);
          notes = [196, 261.63, 329.63, 392, 523.25, 659.25, 783.99, 987.77, 1318.51];
          for (i = 0; i < notes.length; i++) {
            this.tone(notes[i], 0.72, 'triangle', 0.048, null, 0.08 + i * 0.085);
            this.tone(notes[i] * 2, 0.42, 'sine', 0.017, null, 0.12 + i * 0.085);
          }
          this.noise(0.95, 0.05, 6200, 0.8);
          this.tone(1568, 0.36, 'sine', 0.022, null, 0.95);
          this.tone(1975.5, 0.42, 'sine', 0.02, null, 1.12);
          this.tone(2637, 0.5, 'sine', 0.016, null, 1.3);
        }
      } else if (name === 'serve') {
        this.noise(0.09, 0.042, 1900, 0.9);
        this.tone(240, 0.07, 'sine', 0.052, 430);
      } else if (name === 'hit') {
        var p = opts.by === 'player' ? 1 : 0.86;
        this.noise(0.032, 0.055, 1900, 0.8);
        this.tone(215 * p, 0.052, 'triangle', 0.07, 115);
      } else if (name === 'bounce') {
        this.tone(210, 0.045, 'triangle', 0.043, 145);
        this.noise(0.024, 0.018, 900, 0.9);
      } else if (name === 'net') {
        this.noise(0.11, 0.06, 430, 0.6);
        this.tone(120, 0.055, 'sine', 0.035, 80);
      } else if (name === 'score') {
        if (opts.winner === 'player') {
          this.tone(659.25, 0.12, 'sine', 0.05);
          this.tone(880, 0.17, 'sine', 0.052, null, 0.095);
        } else {
          this.tone(392, 0.12, 'sine', 0.042);
          this.tone(293.66, 0.17, 'sine', 0.038, null, 0.095);
        }
      } else if (name === 'win') {
        notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        for (i = 0; i < notes.length; i++) this.tone(notes[i], i === notes.length - 1 ? 0.7 : 0.24, 'triangle', 0.065, null, i * 0.1);
        this.tone(261.63, 0.8, 'sine', 0.05, null, 0.1);
        this.noise(0.65, 0.035, 5400, 0.8, 0.22);
      } else if (name === 'lose') {
        notes = [392, 349.23, 293.66, 220];
        for (i = 0; i < notes.length; i++) this.tone(notes[i], 0.3, 'sine', 0.052, null, i * 0.16);
      } else if (name === 'whoosh') {
        this.noise(0.34, 0.04, 700, 0.7, 0, 'highpass');
        this.tone(250, 0.28, 'sine', 0.035, 820);
      }
    }
  };
  Sound.on = state.soundOn = storeGet('spin11.sound', true) !== false;

  // ═════════════════════════ 粒子特效（抽卡爆闪 / 礼花） ═════════════════════════
  var FX = {
    canvas: $('#fxCanvas'), ctx: null, w: 390, h: 844, dpr: 1,
    particles: [], rings: [], glows: [],
    init: function () { this.ctx = this.canvas.getContext('2d'); this.resize(); },
    resize: function () {
      var rect = app.getBoundingClientRect();
      this.w = Math.max(1, rect.width); this.h = Math.max(1, rect.height);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      if (this.canvas.width !== Math.round(this.w * this.dpr) || this.canvas.height !== Math.round(this.h * this.dpr)) {
        this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
      }
    },
    originOf: function (rect) {
      if (!rect || (!rect.width && !rect.height)) return { x: this.w / 2, y: this.h * 0.42 };
      var ar = app.getBoundingClientRect();
      return { x: rect.left + rect.width / 2 - ar.left, y: rect.top + rect.height / 2 - ar.top };
    },
    burst: function (x, y, rarity, opts) {
      opts = opts || {};
      var palettes = {
        UR: ['#fff5cf', '#ffe08a', '#ffc75a', '#ffb347', '#fffdf0', '#f1ae47'],
        SSR: ['#e6d7ff', '#bca0ff', '#8e7aff', '#68e5ff', '#f5edff', '#7dacff'],
        SR: ['#94eeff', '#d1f9ff', '#e0ff78', '#ffffff']
      };
      var cols = palettes[rarity] || palettes.SR;
      var count = ({ UR: 88, SSR: 50, SR: 24 }[rarity] || 22) * (opts.roster ? 0.6 : 1);
      for (var i = 0; i < count; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 70 + Math.random() * (rarity === 'UR' ? 430 : rarity === 'SSR' ? 300 : 180);
        var life = 0.55 + Math.random() * (rarity === 'UR' ? 0.9 : 0.55);
        this.particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50,
          life: life, max: life, size: 1.3 + Math.random() * (rarity === 'UR' ? 2.8 : 2.0),
          color: cols[Math.floor(Math.random() * cols.length)], grav: rarity === 'UR' ? 190 : 250,
          drag: 1.8, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9, shape: (i % 4 === 0 ? 'star' : i % 5 === 0 ? 'ribbon' : 'dot')
        });
      }
      this.rings.push({ x: x, y: y, r: 8, vr: rarity === 'UR' ? 440 : 280, life: 0.65, max: 0.65, lw: rarity === 'UR' ? 3 : 2, color: cols[1] || cols[0] });
      if (rarity === 'UR' || rarity === 'SSR') {
        this.rings.push({ x: x, y: y, r: 2, vr: 200, life: 0.9, max: 0.9, lw: 2, color: cols[0] });
      }
      this.glows.push({ x: x, y: y, life: 0.55, max: 0.55, radius: rarity === 'UR' ? 250 : rarity === 'SSR' ? 170 : 95, color: rarity === 'UR' ? '255,190,76' : rarity === 'SSR' ? '158,127,255' : '93,224,255' });
    },
    playRarity: function (rarity, rect, opts) {
      this.resize();
      var o = this.originOf(rect);
      this.burst(o.x, o.y, rarity, opts);
      if (rarity === 'UR') { vibrate([18, 30, 22, 55, 70]); }
    },
    confetti: function (win, isUR) {
      this.resize();
      var cols = win
        ? (isUR ? ['#ffe7a1', '#ffc75a', '#fff5d2', '#eea73a', '#d8ff4f'] : ['#d8ff4f', '#5ce4ff', '#ffffff', '#9bea7e', '#ffe08a'])
        : ['#7694a9', '#a8bfcf', '#55758d', '#c4d9e8', '#ff9f78'];
      var count = win ? 82 : 28;
      for (var i = 0; i < count; i++) {
        var x = this.w * (0.05 + Math.random() * 0.9);
        var y = -12 - Math.random() * this.h * 0.2;
        var life = 2.0 + Math.random() * 1.6;
        this.particles.push({
          x: x, y: y, vx: (Math.random() - 0.5) * 150, vy: 100 + Math.random() * 220,
          life: life, max: life, size: 3.2 + Math.random() * 4.3, color: cols[Math.floor(Math.random() * cols.length)],
          grav: 170, drag: 0.55, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 10, shape: 'ribbon'
        });
      }
    },
    update: function (dt) {
      var p, i;
      for (i = this.particles.length - 1; i >= 0; i--) {
        p = this.particles[i];
        p.life -= dt; if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy += p.grav * dt; p.vx *= Math.exp(-p.drag * dt); p.vy *= Math.exp(-p.drag * dt * 0.35);
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      }
      for (i = this.rings.length - 1; i >= 0; i--) {
        var r = this.rings[i]; r.life -= dt; r.r += r.vr * dt * (0.4 + (1 - r.life / r.max)); if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (i = this.glows.length - 1; i >= 0; i--) { this.glows[i].life -= dt; if (this.glows[i].life <= 0) this.glows.splice(i, 1); }
    },
    draw: function () {
      var ctx = this.ctx; if (!ctx) return;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      if (!this.particles.length && !this.rings.length && !this.glows.length) return;
      ctx.save();
      var i;
      for (i = 0; i < this.glows.length; i++) {
        var g = this.glows[i], gt = clamp(g.life / g.max, 0, 1);
        var gr = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.radius * (0.65 + 0.35 * (1 - gt)));
        gr.addColorStop(0, 'rgba(' + g.color + ',' + (0.46 * gt) + ')');
        gr.addColorStop(0.45, 'rgba(' + g.color + ',' + (0.14 * gt) + ')');
        gr.addColorStop(1, 'rgba(' + g.color + ',0)');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, this.w, this.h);
      }
      for (i = 0; i < this.rings.length; i++) {
        var r = this.rings[i], rt = clamp(r.life / r.max, 0, 1);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(r.color, 0.75 * rt); ctx.lineWidth = r.lw * (0.4 + rt * 0.6); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < this.particles.length; i++) {
        var p = this.particles[i], t = clamp(p.life / p.max, 0, 1);
        var a = Math.min(1, t * 1.8);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
        if (p.shape === 'dot') {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.45 + t * 0.55), 0, Math.PI * 2); ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.55, -p.size * 1.55, p.size * 1.1, p.size * 3.1); ctx.restore();
        } else {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          var s = p.size * (0.8 + t * 0.8);
          ctx.beginPath();
          ctx.moveTo(0, -s * 2.4); ctx.quadraticCurveTo(s * .3, -s * .3, s * 2.4, 0);
          ctx.quadraticCurveTo(s * .3, s * .3, 0, s * 2.4); ctx.quadraticCurveTo(-s * .3, s * .3, -s * 2.4, 0);
          ctx.quadraticCurveTo(-s * .3, -s * .3, 0, -s * 2.4); ctx.fill(); ctx.restore();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
  function rgba(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // ═════════════════════════ UR 登场秀 ═════════════════════════
  var UR = {
    overlay: $('#urShowcase'), canvas: $('#urSpark'), ctx: null, w: 390, h: 844, dpr: 1,
    open: false, leaving: false, age: 0, acc: 0, particles: [], autoTimer: null, leaveTimer: null, restoreFocus: null, onDone: null,
    init: function () {
      this.ctx = this.canvas.getContext('2d');
      this.overlay.setAttribute('tabindex', '-1');
      this.resize();
    },
    resize: function () {
      var rect = app.getBoundingClientRect();
      this.w = Math.max(1, rect.width); this.h = Math.max(1, rect.height);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      if (this.canvas.width !== Math.round(this.w * this.dpr) || this.canvas.height !== Math.round(this.h * this.dpr)) {
        this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
      }
    },
    colors: ['#fff3c4', '#ffd66e', '#ffb94f', '#ffe6a5', '#ff9a3b', '#ffffff'],
    addParticle: function (x, y, vx, vy, life, size, star) {
      this.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, star: star, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 5, color: this.colors[Math.floor(Math.random() * this.colors.length)] });
    },
    burst: function (nx, ny, count) {
      for (var i = 0; i < count; i++) {
        var a = Math.random() * Math.PI * 2, sp = 110 + Math.random() * 420;
        this.addParticle(nx * this.w, ny * this.h, Math.cos(a) * sp, Math.sin(a) * sp - 30, 0.8 + Math.random() * 1.2, 1.3 + Math.random() * 2.4, Math.random() < 0.36);
      }
    },
    fill: function (p) {
      $('#urRank').textContent = '#' + pad2(p.rank);
      $('#urMark').textContent = p.mark;
      $('#urName').textContent = p.name;
      $('#urBigName').textContent = p.name;
      $('#urEn').textContent = p.en.toUpperCase() + ' · ' + p.country;
      $('#urMeta').textContent = (p.gender === 'M' ? '男单' : '女单') + '世界第 ' + p.rank + ' · ' + p.styleName;
      $('#urFrontCard').style.setProperty('--kit', p.kit);
      $('#urFrontCard').style.setProperty('--kit2', p.kit2);
      $('#urAnnounce').textContent = 'UR 降临！' + p.name + '，' + (p.gender === 'M' ? '男单' : '女单') + '世界第 ' + p.rank + '，' + p.styleName + '。';
    },
    show: function (player, opts) {
      opts = opts || {};
      if (this.open) return;
      this.fill(player);
      this.resize();
      this.particles = []; this.age = 0; this.acc = 0;
      this.overlay.hidden = false;
      this.overlay.classList.remove('show', 'leaving');
      void this.overlay.offsetWidth;
      this.overlay.classList.add('show');
      this.open = true; this.leaving = false;
      this.restoreFocus = document.activeElement;
      this.onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
      this.burst(0.5, 0.43, 74);
      Sound.play('rarity', { rarity: 'UR' });
      vibrate([22, 34, 24, 55, 70]);
      clearTimeout(this.autoTimer); clearTimeout(this.leaveTimer);
      var duration = opts.duration || 3500;
      var self = this;
      this.autoTimer = setTimeout(function () { self.hide(); }, duration);
      try { this.overlay.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    },
    hide: function (cb) {
      if (!this.open && !this.leaving) { if (typeof cb === 'function') cb(); return; }
      var self = this;
      clearTimeout(this.autoTimer);
      this.open = false; this.leaving = true;
      this.overlay.classList.remove('show'); this.overlay.classList.add('leaving');
      if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
      clearTimeout(this.leaveTimer);
      this.leaveTimer = setTimeout(function () {
        self.overlay.hidden = true; self.overlay.classList.remove('leaving');
        self.leaving = false;
        if (self.restoreFocus && self.restoreFocus.focus) { try { self.restoreFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
        if (typeof self.onDone === 'function') { var fn = self.onDone; self.onDone = null; fn(); }
        if (typeof cb === 'function') cb();
      }, 330);
    },
    closeImmediate: function () {
      clearTimeout(this.autoTimer); clearTimeout(this.leaveTimer);
      this.open = false; this.leaving = false; this.particles = [];
      this.overlay.hidden = true; this.overlay.classList.remove('show', 'leaving');
      if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
    },
    update: function (dt) {
      if (!this.open || !this.ctx) return;
      this.age += dt;
      this.acc += dt * 55;
      while (this.acc >= 1) {
        this.acc -= 1;
        var r = Math.random(), x, y;
        if (r < 0.55) { x = Math.random() * this.w; y = this.h * (0.78 + Math.random() * 0.25); }
        else if (r < 0.78) { x = -8; y = Math.random() * this.h * 0.9; }
        else { x = this.w + 8; y = Math.random() * this.h * 0.9; }
        this.addParticle(x, y, (Math.random() - 0.5) * 36, -(35 + Math.random() * 95), 1.2 + Math.random() * 1.5, 0.7 + Math.random() * 1.8, Math.random() < 0.32);
      }
      var ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = this.particles.length - 1; i >= 0; i--) {
        var p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy -= 10 * dt; p.vx *= Math.exp(-0.7 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y < -30) { p.y = this.h + 10; p.x = Math.random() * this.w; }
        var a = Math.min(1, (p.life / p.max) * 2.6) * (0.55 + 0.45 * Math.sin(this.age * 3 + p.rot) ** 2);
        ctx.globalAlpha = a; ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.star) {
          var s = p.size * 1.8;
          ctx.beginPath(); ctx.moveTo(0, -s * 2.2); ctx.quadraticCurveTo(s * .25, -s * .25, s * 2.2, 0);
          ctx.quadraticCurveTo(s * .25, s * .25, 0, s * 2.2); ctx.quadraticCurveTo(-s * .25, s * .25, -s * 2.2, 0);
          ctx.quadraticCurveTo(-s * .25, -s * .25, 0, -s * 2.2); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };

  // ═════════════════════════ 首页 / 难度 / 图鉴 ═════════════════════════
  function playerGenderLabel(p) { return p.gender === 'M' ? '男单' : '女单'; }
  function updateCareerUI() {
    var c = state.career || {};
    var wins = {};
    (c.wins || []).forEach(function (id) { wins[id] = 1; });
    var count = Object.keys(wins).length;
    var text = c.played ? ('已出战 ' + c.played + ' 场 · 已击败 ' + count + '/20 位前十 · 最长回合 ' + (c.bestRally || 0) + ' 拍') : '20 位对手已就位，等你来抽。';
    setText($('#careerLine'), text);
  }
  function setDifficulty(d, silent) {
    state.difficulty = clamp(d | 0, 0, 2);
    $$('#diffSeg button').forEach(function (b) {
      var on = Number(b.dataset.diff) === state.difficulty;
      b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    setText($('#diffDesc'), DATA.DIFFICULTY[state.difficulty].desc);
    if (!silent) Sound.play('click');
  }
  function updateSoundButtons() {
    $$('.js-sound').forEach(function (b) {
      var use = b.querySelector('use'); if (use) use.setAttribute('href', state.soundOn ? '#i-sound' : '#i-mute');
      b.classList.toggle('is-off', !state.soundOn);
      b.setAttribute('aria-label', state.soundOn ? '关闭声音' : '开启声音');
      b.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
    });
  }
  function toggleSound() {
    state.soundOn = !state.soundOn; Sound.on = state.soundOn; storeSet('spin11.sound', state.soundOn);
    updateSoundButtons();
    if (state.soundOn) { Sound.ensure(); Sound.play('click'); }
    toast(state.soundOn ? '声音已开启' : '声音已关闭', 1100);
  }
  var toastTimer = null;
  function toast(msg, ms) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 1700);
  }
  function renderRoster() {
    var list = DATA.PLAYERS.filter(function (p) { return p.gender === state.rosterGender; });
    if (!list.some(function (p) { return p.id === state.rosterSelectedId; })) {
      state.rosterSelectedId = list[0].id;
    }
    var selected = DATA.BY_ID[state.rosterSelectedId];
    var grid = $('#rosterGrid');
    grid.innerHTML = list.map(function (p) {
      return '<button type="button" class="roster-card rarity-' + p.rarity + (p.id === state.rosterSelectedId ? ' selected' : '') + '" data-id="' + p.id + '" style="--kit:' + p.kit + '" aria-label="' + p.name + '，' + playerGenderLabel(p) + '世界第 ' + p.rank + '，' + p.rarity + '">' +
        '<span class="rc-rank">' + pad2(p.rank) + '</span>' +
        '<span class="rc-mark">' + p.mark + '</span>' +
        '<span class="rc-info"><strong>' + (p.short || p.name) + '</strong><small>' + p.country + ' · ' + p.points + ' PTS</small></span>' +
        '<span class="rc-rarity">' + p.rarity + '</span></button>';
    }).join('');
    $$('#rosterTabs button').forEach(function (b) {
      var on = b.dataset.gender === state.rosterGender;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    // 底部选中信息
    var p = selected;
    var avatar = $('#rdAvatar'); avatar.style.setProperty('--kit', p.kit); setText(avatar, p.mark);
    var tag = $('#rdRarity'); tag.className = 'rarity-tag r-' + p.rarity; tag.textContent = p.rarity + (p.rarity === 'UR' ? ' · 唯一' : '');
    setText($('#rdMeta'), playerGenderLabel(p) + ' #' + p.rank + ' · ' + p.country + ' · ' + p.points + ' 分');
    setText($('#rdName'), p.name);
    setText($('#rdStyle'), p.styleName + ' · 实力 ' + p.rating);
    $('#btnChallenge').innerHTML = '<span>挑战 ' + (p.short || p.name) + '</span><svg class="ic"><use href="#i-arrow"></use></svg>';
    var dock = $('#rosterDock'); dock.classList.remove('bump'); void dock.offsetWidth; dock.classList.add('bump');
  }
  function selectRosterPlayer(id, trigger) {
    var p = DATA.BY_ID[id]; if (!p) return;
    state.rosterSelectedId = id;
    if (p.gender !== state.rosterGender) state.rosterGender = p.gender;
    renderRoster();
    if (trigger) {
      if (p.rarity === 'UR') {
        var card = $('.roster-card[data-id="' + id + '"]');
        var rect = card ? card.getBoundingClientRect() : app.getBoundingClientRect();
        FX.playRarity('UR', rect, { roster: true });
        Sound.play('rarity', { rarity: 'UR' });
        UR.show(p, { duration: 3600 });
      } else {
        Sound.play('click');
      }
    }
    if (window.innerWidth <= 520) {
      var sc = $('#rosterScroll'), grid = $('#rosterGrid');
      // 不自动滚到底，保留用户的浏览节奏
    }
  }
  function openRoster(gender, id, trigger) {
    state.rosterGender = gender || state.rosterGender || 'M';
    if (id) state.rosterSelectedId = id;
    else {
      var list = DATA.PLAYERS.filter(function (p) { return p.gender === state.rosterGender; });
      if (!list.some(function (p) { return p.id === state.rosterSelectedId; })) state.rosterSelectedId = list[0].id;
    }
    setScreen('roster');
    if (id) selectRosterPlayer(id, !!trigger);
    else Sound.play('click');
  }
  function triggerRosterURShow() {
    state.rosterGender = 'M'; state.rosterSelectedId = 'wangcq'; renderRoster();
    var p = DATA.BY_ID.wangcq, card = $('.roster-card[data-id="wangcq"]');
    FX.playRarity('UR', card ? card.getBoundingClientRect() : app.getBoundingClientRect(), { roster: true });
    Sound.play('rarity', { rarity: 'UR' });
    UR.show(p, { duration: 3600 });
  }

  // ═════════════════════════ 开局抽卡 ═════════════════════════
  function chooseDrawCards() {
    var pool = DATA.PLAYERS.slice();
    var cards = [];
    var weights = DATA.RARITY_WEIGHT;
    for (var k = 0; k < 3; k++) {
      var avail = pool.filter(function (p) { return cards.indexOf(p) < 0; });
      var rarityPick = null, sum = 0, rarities = ['UR', 'SSR', 'SR'], ws = [];
      for (var r = 0; r < rarities.length; r++) {
        var has = avail.some(function (p) { return p.rarity === rarities[r]; });
        var w = has ? (weights[rarities[r]] || 0) : 0; ws.push(w); sum += w;
      }
      var roll = Math.random() * sum, acc = 0;
      for (var j = 0; j < rarities.length; j++) {
        acc += ws[j]; if (roll <= acc) { rarityPick = rarities[j]; break; }
      }
      if (!rarityPick) rarityPick = 'SR';
      var group = avail.filter(function (p) { return p.rarity === rarityPick; });
      var pick = group[Math.floor(Math.random() * group.length)];
      cards.push(pick);
    }
    return cards;
  }
  function frontMarkup(p) {
    return '<span class="cf-shine"></span>' +
      '<span class="cf-top"><b>#' + pad2(p.rank) + '</b><em>' + p.rarity + '</em></span>' +
      '<span class="cf-mark" style="--kit:' + p.kit + '">' + p.mark + '</span>' +
      '<span class="cf-bottom"><strong>' + (p.short || p.name) + '</strong><small>' + p.country + ' · ' + p.points + ' PTS</small></span>';
  }
  function prepareDraw() {
    state.drawToken++;
    state.drawRevealed = false; state.drawPick = -1;
    state.drawCards = chooseDrawCards();
    var deck = $('#deck'); deck.classList.remove('has-flip');
    $$('.draw-card').forEach(function (card, i) {
      card.classList.remove('is-flipped', 'dimmed'); card.disabled = false;
      var p = state.drawCards[i], front = $('.card-front', card);
      front.className = 'card-front rarity-' + p.rarity;
      front.innerHTML = frontMarkup(p);
      card.setAttribute('aria-label', '翻开第 ' + (i + 1) + ' 张卡');
      card.style.animationDelay = (i * 70) + 'ms';
    });
    $('#drawPlaceholder').hidden = false;
    var rb = $('#drawResultBody'); rb.hidden = true; rb.innerHTML = ''; rb.className = 'draw-result';
    var fight = $('#btnFight'); fight.disabled = true;
    setText($('strong', fight), '先抽一张卡'); setText($('small', fight), 'FLIP TO REVEAL');
    $('#btnRedraw').hidden = true;
    $('#deck').style.pointerEvents = '';
  }
  function resultMarkup(p) {
    var styleBadge = p.styleName;
    return '<div class="dr-head">' +
      '<span class="rarity-tag r-' + p.rarity + '">' + p.rarity + (p.rarity === 'UR' ? ' · 唯一' : '') + '</span>' +
      '<span class="dr-rank">' + playerGenderLabel(p) + '世界第 ' + p.rank + ' · ' + p.points + ' 分</span></div>' +
      '<div class="dr-name-line"><strong>' + p.name + '</strong><span>' + p.en.toUpperCase() + '</span></div>' +
      '<div class="dr-meta"><span class="dot"></span><b>' + p.countryName + ' · ' + p.country + '</b><span class="dot"></span><span>' + styleBadge + '</span><span class="dot"></span><span>实力 ' + p.rating + '</span></div>';
  }
  function flipCard(index) {
    if (state.drawRevealed) return;
    var cards = state.drawCards, p = cards[index]; if (!p) return;
    state.drawRevealed = true; state.drawPick = index;
    var token = state.drawToken;
    var cardEls = $$('.draw-card'), chosen = cardEls[index];
    Sound.ensure(); Sound.play('flip'); vibrate(12);
    chosen.classList.add('is-flipped'); $('#deck').classList.add('has-flip');
    cardEls.forEach(function (c, i) { if (i !== index) c.classList.add('dimmed'); });
    setTimeout(function () {
      if (token !== state.drawToken) return;
      revealDrawResult(p, index);
    }, 510);
  }
  function revealDrawResult(p, index) {
    var rb = $('#drawResultBody');
    $('#drawPlaceholder').hidden = true;
    rb.hidden = false; rb.className = 'draw-result rarity-' + p.rarity;
    rb.innerHTML = resultMarkup(p);
    // 重播进入动画
    rb.style.animation = 'none'; void rb.offsetWidth; rb.style.animation = '';
    var fight = $('#btnFight'); fight.disabled = false;
    setText($('strong', fight), '迎战 ' + (p.short || p.name));
    setText($('small', fight), p.rarity === 'UR' ? 'UR 已降临 · 点击上台' : (p.rarity + ' 对手 · 点击上台'));
    $('#btnRedraw').hidden = false;
    var card = $$('.draw-card')[index];
    var rect = card.getBoundingClientRect();
    FX.playRarity(p.rarity, rect);
    Sound.play('rarity', { rarity: p.rarity });
    if (p.rarity === 'UR') {
      vibrate([20, 35, 20, 50, 70]);
      setTimeout(function () { UR.show(p, { duration: 3800, source: 'draw' }); }, 430);
    }
  }
  function redraw() {
    Sound.play('click'); prepareDraw();
    // 牌背轻微重排动画
    var deck = $('#deck'); deck.animate(
      [{ transform: 'translateY(9px) scale(.96)', opacity: .35 }, { transform: 'none', opacity: 1 }],
      { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
  }

  // ═════════════════════════ 屏幕切换 ═════════════════════════
  function setScreen(name) {
    if (state.screen === 'game' && name !== 'game') {
      state.paused = true;
      $('#pauseModal').hidden = true; $('#matchResult').hidden = true; state.pauseOpen = false;
    }
    state.screen = name;
    $$('.screen').forEach(function (s) {
      var on = s.dataset.screen === name;
      s.classList.toggle('is-active', on); s.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    app.dataset.screen = name;
    if (name === 'home') { updateCareerUI(); }
    if (name === 'draw') { prepareDraw(); }
    if (name === 'roster') { renderRoster(); }
    if (name === 'game') { syncGameLayout(); }
  }
  function goHome() {
    if (state.screen === 'game') { state.match = null; state.paused = true; }
    if (UR.open) UR.closeImmediate();
    setScreen('home'); Sound.play('click');
  }
  function syncGameLayout() {
    if (!gameRenderer) return;
    var topEl = $('#gameTop'), bottomEl = $('#gameBottom');
    var top = topEl ? topEl.offsetHeight : 140, bottom = bottomEl ? bottomEl.offsetHeight : 155;
    gameRenderer.resize();
    gameRenderer.setInsets(top + 3, bottom + 4);
  }

  // ═════════════════════════ 玩法说明 / 分享 ═════════════════════════
  var HOW = {
    control: function () {
      return '<p class="how-lead">球的横向移动由系统自动跟位。你只要<b>读懂来球旋转，点对回球球路</b>。接球可以提前预点，球落台后会自动出手。</p>' +
        '<div class="how-grid">' +
        '<div class="how-item"><span class="how-icon">发</span><div><strong>你发球：选一种旋转</strong><small>上旋 / 下旋 / 左侧旋 / 右侧旋。点击立即发出，球须先落己方台面，再落对方台面。</small></div></div>' +
        '<div class="how-item"><span class="how-icon cyan">接</span><div><strong>接球：提前点球路</strong><small>发球飞行时就可以点「快攻 / 上旋 / 下旋 / 左侧旋 / 右侧旋」。来球落台后到击球线，自动用你预点的球路回击。</small></div></div>' +
        '<div class="how-item"><span class="how-icon pink">移</span><div><strong>左右拖动：微调站位</strong><small>手指在球场上左右滑动，或按键盘 ← →，可以临时挪动站位；松手后会自动继续跟球。</small></div></div>' +
        '<div class="how-item"><span class="how-icon orange">键</span><div><strong>键盘也顺手</strong><small>1 快攻 · 2 上旋 · 3 下旋 · 4 左侧旋 · 5 右侧旋 · P 暂停。接球时按早不按晚，预点会被记住。</small></div></div>' +
        '</div>' +
        '<div class="how-callout"><b>最容易下网的一种球：</b>对手回过来的是重下旋，你却用「快攻」硬怼。用「上旋」把球拉起来，或回一板「下旋」更稳。</div>';
    },
    spin: function () {
      return '<p class="how-lead">五条球路，克制关系全靠旋转。回球前先看提示栏告诉你来球是什么旋转，<b>亮起绿点的按钮</b>是推荐球路。</p>' +
        '<div class="how-spin-row"><span class="how-icon">快</span><p><b>快攻 · 低平快</b> —— 弧线低、速度快，用来抢节奏。遇到重下旋容易下网，别硬怼。</p></div>' +
        '<div class="how-spin-row"><span class="how-icon cyan">上</span><p><b>上旋 · 过网急坠</b> —— 球向前冲、落台后往前窜，是拉起下旋和主动进攻的主力。</p></div>' +
        '<div class="how-spin-row"><span class="how-icon blue">下</span><p><b>下旋 · 飘着走</b> —— 弧线高、落台后减速，用来打乱对手节奏；遇上旋来球要控制好弧线。</p></div>' +
        '<div class="how-spin-row"><span class="how-icon pink">左</span><p><b>左侧旋 · 朝左拐</b> —— 球在空中向左弯曲，落台后继续向左拐，专门撕开对手站位。</p></div>' +
        '<div class="how-spin-row"><span class="how-icon orange">右</span><p><b>右侧旋 · 朝右拐</b> —— 与左侧旋相反，向右弯曲。连续左右侧旋，对手最容易顾此失彼。</p></div>' +
        '<div class="how-callout"><b>口诀：</b>下旋来球 → 上旋拉起 / 回搓；上旋来球 → 上旋对拉 / 侧旋变线；不转球 → 快攻偷分。</div>';
    },
    rules: function () {
      return '<p class="how-lead">11 分制，单局定胜负。<b>先到 11 分且领先 2 分</b>的一方获胜；10 平之后必须净胜 2 分。</p>' +
        '<div class="how-rule"><b>1</b><p><strong>发球轮换：</strong>开局由一方先发，之后每 2 分换发；10 平后每 1 分换发。</p></div>' +
        '<div class="how-rule"><b>2</b><p><strong>合法发球：</strong>球须先落己方台面，再过网落对方台面；发球擦网后仍合法落台，判重发，不计分。</p></div>' +
        '<div class="how-rule"><b>3</b><p><strong>合法回球：</strong>来球须在己方台面落一次后回击，过网落对方台面。球落己方台面两次、下网、出界都失分。</p></div>' +
        '<div class="how-rule"><b>4</b><p><strong>真实比例：</strong>球台 2.74 × 1.525 米，网高 15.25 厘米，球直径 40 毫米。旋转会产生真实的弧线、落台加速与侧拐。</p></div>' +
        '<div class="how-rule"><b>5</b><p><strong>难度：</strong>休闲 / 标准 / 传奇会调整对手的失误率、落点质量和回球压迫感；图鉴评分越高的对手越稳。</p></div>';
    }
  };
  function renderHow(tab) {
    state.howTab = tab;
    $$('#howTabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.how === tab); });
    $('#howPanel').innerHTML = HOW[tab]();
  }
  function openHow() {
    state.howReturnFocus = document.activeElement;
    $('#howModal').hidden = false; renderHow('control'); Sound.play('click');
    try { $('#btnHowClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function closeHow() {
    $('#howModal').hidden = true;
    if (state.howReturnFocus && state.howReturnFocus.focus) { try { state.howReturnFocus.focus({ preventScroll: true }); } catch (e) {} }
  }
  function openShare(titleText) {
    var url = location.href;
    var isFile = location.protocol === 'file:';
    var wechat = /MicroMessenger/i.test(navigator.userAgent || '');
    var title = $('#shareTitle'), text = $('#shareText'), code = $('#shareUrl'), use = $('#btnUseShare'), copy = $('#btnCopyLink');
    $('#shareArrow').hidden = !wechat;
    if (wechat) {
      title.innerHTML = '点右上角「···」<br><span class="accent">发送给朋友。</span>';
      text.textContent = '在微信里点击右上角「···」，选择「发送给朋友」，好友点开链接就能直接玩。';
    } else {
      title.innerHTML = '发给微信好友，<br><span class="accent">拉 TA 上台开打。</span>';
      text.textContent = isFile
        ? '当前是本地预览文件。把这个 HTML 放到任意静态托管（或直接用微信打开托管后的链接），再点右上角「···」发送给朋友。'
        : '复制下面的链接发给微信好友，好友在微信里点开即可直接玩。分享战绩时，可以把下面的文案一起带上。';
    }
    if (titleText) text.textContent = titleText + (isFile ? '（当前为本地预览，部署后好友才能打开链接）' : '');
    if (isFile) {
      code.textContent = '本地预览 · 部署后的 https 链接会显示在这里';
      copy.hidden = true; use.hidden = true;
    } else {
      code.textContent = url;
      copy.hidden = false;
      use.hidden = !(navigator.share && !wechat);
    }
    $('#shareModal').hidden = false; Sound.play('click');
    try { $('#btnShareClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function closeShare() { $('#shareModal').hidden = true; }
  function copyLink() {
    var url = location.href, code = $('#shareUrl').textContent;
    function done() { toast('链接已复制，去微信粘贴给好友吧', 1900); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(done, function () { fallbackCopy(url); });
    } else fallbackCopy(url);
    function fallbackCopy(txt) {
      try {
        var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); done();
      } catch (e) { toast('复制失败，请长按地址栏手动复制', 1900); }
    }
  }
  function useSystemShare() {
    if (!navigator.share) return;
    navigator.share({ title: '旋球十一 SPIN 11', text: '抽一位 WTT 世界前十，用旋转拿下第 11 分！', url: location.href }).catch(function () {});
  }

  // ═════════════════════════ 比赛 UI 与循环 ═════════════════════════
  var gameRenderer = null;
  var ui = { scoreP: -1, scoreA: -1 };
  var lastCalloutTimer = null;
  function showCallout(title, sub, tone, ms) {
    var el = $('#callout');
    el.className = 'callout show ' + (tone || '');
    setText($('strong', el), title); setText($('small', el), sub || '');
    clearTimeout(lastCalloutTimer);
    lastCalloutTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 1120);
  }
  function hideCallout() { clearTimeout(lastCalloutTimer); var el = $('#callout'); if (el) el.classList.remove('show'); }
  var SHOT_EN = { drive: 'DRIVE', loop: 'TOPSPIN', chop: 'BACKSPIN', left: 'LEFT SPIN', right: 'RIGHT SPIN' };

  function updateMatchHeader(m) {
    var p = m.opponent;
    setText($('#gameAiRank'), '#' + pad2(p.rank));
    setText($('#gameAiCountry'), p.country + ' · ' + playerGenderLabel(p));
    setText($('#gameAiName'), p.short || p.name);
    setText($('#matchRoundLabel'), '11分制 · 净胜2分');
  }
  function updateScoreUI(m) {
    if (ui.scoreP !== m.scores.player) {
      if (ui.scoreP >= 0) { var sp = $('#scorePlayer'); sp.classList.remove('bump'); void sp.offsetWidth; sp.classList.add('bump'); }
      setText($('#scorePlayer'), m.scores.player); ui.scoreP = m.scores.player;
    }
    if (ui.scoreA !== m.scores.ai) {
      if (ui.scoreA >= 0) { var sa = $('#scoreAi'); sa.classList.remove('bump'); void sa.offsetWidth; sa.classList.add('bump'); }
      setText($('#scoreAi'), m.scores.ai); ui.scoreA = m.scores.ai;
    }
  }
  function startMatch(opponent) {
    if (!opponent) return;
    Sound.ensure(); Sound.play('click');
    if (UR.open) UR.closeImmediate();
    $('#pauseModal').hidden = true; $('#matchResult').hidden = true; $('#howModal').hidden = true; $('#shareModal').hidden = true;
    state.matchToken++;
    state.opponent = opponent; state.paused = false; state.pauseOpen = false; state.matchOverShown = false;
    state.match = E.createMatch({ opponent: opponent, difficulty: state.difficulty, rng: Math.random });
    ui.scoreP = -1; ui.scoreA = -1;
    updateMatchHeader(state.match); updateScoreUI(state.match);
    hideCallout();
    if (!gameRenderer) gameRenderer = new R.GameRenderer($('#gameCanvas'));
    if (gameRenderer) { gameRenderer.ripples = []; gameRenderer.impacts = []; gameRenderer.sparks = []; gameRenderer.trail = []; gameRenderer.flash = 0; gameRenderer.shake = 0; gameRenderer.visual.aiX = state.match.ai.x; gameRenderer.visual.playerX = state.match.player.x; }
    setScreen('game');
    showCallout('比赛开始', '你 vs ' + (opponent.short || opponent.name) + ' · ' + DATA.DIFFICULTY[state.difficulty].name + '难度', 'gold', 1250);
    Sound.play('whoosh');
  }
  function openPause(auto) {
    if (state.screen !== 'game' || !state.match || state.match.phase === 'match_over' || state.matchOverShown) return;
    if (state.pauseOpen) return;
    state.paused = true; state.pauseOpen = true;
    setText($('#pauseScoreLine'), (state.match.opponent.short || state.match.opponent.name) + ' ' + state.match.scores.ai + ' : ' + state.match.scores.player + ' 你');
    $('#pauseModal').hidden = false;
    if (!auto) Sound.play('click');
  }
  function resumeGame() {
    if (!state.pauseOpen) return;
    state.pauseOpen = false; state.paused = false; $('#pauseModal').hidden = true; Sound.play('click');
  }
  function restartMatch() {
    $('#pauseModal').hidden = true; state.pauseOpen = false; state.paused = false;
    if (state.opponent) startMatch(state.opponent);
  }
  function quitMatch() {
    $('#pauseModal').hidden = true; $('#matchResult').hidden = true;
    state.pauseOpen = false; state.paused = true; state.match = null; state.matchToken++;
    setScreen('home'); Sound.play('click');
  }
  function describePoint(e, m) {
    var w = e.winner, lh = e.lastHitter, err = m.ball && m.ball.lastError;
    if (w === 'player') {
      if (e.reason === 'unreturned') {
        return lh === 'player' ? ['漂亮！', '对手没接到，你拿下这一分。'] : ['得分！', '对手回球出界，你得分。'];
      }
      if (e.reason === 'fault_serve' || e.reason === 'fault_serve_own_double' || e.reason === 'fault_serve_wrong_bounce') return ['发球送礼', '对手发球失误，你得分。'];
      if (e.reason === 'fault_own_side') return ['好球！', '对手回球落错半台，你得分。'];
      if (e.reason === 'ai_out_of_reach') return ['漂亮！', '对手够不到这个落点。'];
      return ['得分！', '这一分属于你。'];
    }
    if (e.reason === 'unreturned') return ['没接住', '对手拿下这一分，下一球再来。'];
    if (e.reason === 'fault_own_side') return ['落错半台', '回球落在己方半台，对手得分。'];
    if (e.reason === 'fault_serve' || e.reason === 'fault_serve_own_double' || e.reason === 'fault_serve_wrong_bounce') return ['发球失误', '发球没有合法落台，对手得分。'];
    if (e.reason === 'missed_table' || e.reason === 'unreturned') return err === 'net' ? ['吃转了', '回球下网，对手得分。'] : ['出界了', '回球出界，对手得分。'];
    return ['可惜', '对手拿下这一分。'];
  }
  function handlePointEvent(e) {
    var m = state.match; if (!m) return;
    updateScoreUI(m);
    var d = describePoint(e, m), title = d[0], sub = d[1], tone = e.winner === 'player' ? '' : 'bad';
    if (e.scores.player === 10 && e.scores.ai === 10) { title = '10 平！'; sub = '每分轮换发球 · 净胜 2 分者胜'; tone = 'gold'; }
    else if (e.gamePoint === 'player') { title = '局点！'; sub = e.winner === 'player' ? '再得 1 分，就能拿下这一局。' : '顶住这一分，把局点握在自己手里。'; tone = 'gold'; }
    else if (e.gamePoint === 'ai') { title = '对手局点'; sub = '这一分必须拿下！'; tone = 'bad'; }
    showCallout(title, sub, tone, 1120);
    Sound.play('score', { winner: e.winner });
  }
  function handleMatchOver(e) {
    var m = state.match; if (!m || state.matchOverShown) return;
    state.matchOverShown = true; state.paused = true;
    var win = e.winner === 'player';
    state.career.played = (state.career.played || 0) + 1;
    state.career.wins = state.career.wins || [];
    if (win) {
      if (state.career.wins.indexOf(m.opponent.id) < 0) state.career.wins.push(m.opponent.id);
      state.career.bestRally = Math.max(state.career.bestRally || 0, e.stats.longestRally);
    }
    storeSet('spin11.career', state.career); updateCareerUI();
    FX.confetti(win, m.opponent.rarity === 'UR');
    Sound.play(win ? 'win' : 'lose');
    var myToken = state.matchToken;
    setTimeout(function () { if (myToken !== state.matchToken || state.screen !== 'game') return; showMatchResult(e); }, 380);
  }
  function showMatchResult(e) {
    var m = state.match; if (!m) return;
    var win = e.winner === 'player', opp = m.opponent, urWin = win && opp.rarity === 'UR';
    var card = $('.mr-card');
    card.className = 'mr-card ' + (win ? (urWin ? 'win ur-win' : 'win') : 'lose');
    setText($('#mrRarity'), opp.rarity + ' 对手 · ' + playerGenderLabel(opp) + ' #' + opp.rank);
    setText($('#mrEyebrow'), win ? 'VICTORY · 比赛结束' : 'DEFEAT · 比赛结束');
    setText($('#mrTitle'), urWin ? '你击败了 UR 王楚钦' : (win ? '胜利' : '惜败'));
    setText($('#mrSub'), win
      ? (urWin ? '世界前十的王牌，被你亲手拉下马。' : '漂亮！抓住机会拿下赛点。')
      : (opp.name + ' 拿下这一局。换个球路，再战一场！'));
    setText($('#mrAiName'), opp.short || opp.name);
    setText($('#mrAiScore'), e.scores.ai); setText($('#mrPlayerScore'), e.scores.player);
    setText($('#msLongest'), e.stats.longestRally);
    setText($('#msWinners'), Math.max(0, e.stats.playerPoints - e.stats.playerErrors - e.stats.aiErrors));
    setText($('#msErrors'), e.stats.playerErrors);
    setText($('#msPoints'), e.stats.playerPoints);
    $('#matchResult').hidden = false;
  }
  function handleEngineEvents(events) {
    var m = state.match; if (!m) return;
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (gameRenderer) gameRenderer.onEvent(e);
      if (e.type === 'serve') { Sound.play('serve'); }
      else if (e.type === 'hit') { Sound.play('hit', { by: e.by }); }
      else if (e.type === 'bounce') { Sound.play('bounce'); }
      else if (e.type === 'net') { Sound.play('net'); }
      else if (e.type === 'let') { showCallout('擦网！', '发球擦网后仍合法落台 · 重发，不计分', 'gold', 900); Sound.play('net'); }
      else if (e.type === 'point') { handlePointEvent(e); }
      else if (e.type === 'matchOver') { handleMatchOver(e); }
      else if (e.type === 'bufferExpired') { /* 预点过期，不打扰玩家 */ }
    }
  }
  function pressShot(type) {
    var m = state.match; if (!m || state.screen !== 'game' || state.paused || state.matchOverShown) return;
    Sound.ensure();
    var res = m.playerShoot(type);
    if (res.ok) {
      if (res.action === 'buffer') Sound.play('tick');
    } else if (res.reason === 'too_late') {
      Sound.play('click'); showCallout('慢了半拍', '球已经飞过击球点，下一拍早点预点。', 'bad', 720);
    } else if (res.reason === 'not_now' && m.phase === 'let_wait') {
      // 等重发，不反馈
    }
  }
  function updateGameUI(dt) {
    var m = state.match; if (!m) return;
    var b = m.ball, adv = m.getReturnAdvice(), inRally = m.phase === 'rally';
    updateScoreUI(m);
    // 发球权
    var nextServer = m.server;
    if (m.phase === 'point_over') nextServer = m.serverFor(m.scores.player + m.scores.ai);
    var pill = $('#servePill');
    setText($('span', pill), nextServer === 'player' ? '你的发球' : '对手发球');
    pill.classList.toggle('ai', nextServer === 'ai');
    // 状态条
    var turn = '';
    if (m.phase === 'serve_wait') turn = '你的发球局';
    else if (m.phase === 'ai_serve_wait') turn = '对手准备发球';
    else if (m.phase === 'rally') {
      if (b && b.lastHit === 'ai') turn = m.pendingShot ? '已预点 · 等球到' : '对手来球 · 选球路';
      else if (b && b.lastHit === 'player' && b.isServe) turn = '发球飞行中';
      else turn = '相持中';
    } else if (m.phase === 'let_wait') turn = '擦网重发';
    else if (m.phase === 'point_over') turn = '准备下一分';
    else if (m.phase === 'match_over') turn = '比赛结束';
    setText($('#turnChip'), turn);
    setText($('#rallyChip'), m.phase === 'rally' ? '回合 ' + m.rallyHits + ' 拍' : '本局最长 ' + m.stats.longestRally + ' 拍');
    var gp = m.phase !== 'match_over' ? m.gamePoint : null;
    var gpChip = $('#gamePointChip'); gpChip.hidden = !gp;
    if (gp) setText(gpChip, gp === 'player' ? '你的局点' : '对手局点');

    var serveMode = m.phase === 'serve_wait' || (m.phase === 'let_wait' && m.server === 'player');
    var pad = $('#shotPad'); pad.classList.toggle('serve-mode', serveMode);
    var locked = !(m.phase === 'serve_wait' || m.phase === 'rally');
    var buffered = inRally && b && b.lastHit === 'ai' ? m.pendingShot : null;
    $$('.shot-btn', pad).forEach(function (btn) {
      var shot = btn.dataset.shot;
      var disabled = locked || (shot === 'drive' && serveMode);
      btn.disabled = !!disabled;
      var small = $('small', btn);
      setText(small, serveMode ? '发球' : SHOT_EN[shot]);
      var rec = false, risky = false;
      if (inRally && b && b.lastHit === 'ai' && adv.kind === 'incoming' && !buffered) {
        rec = adv.good.indexOf(shot) >= 0; risky = (adv.risky || []).indexOf(shot) >= 0;
      }
      btn.classList.toggle('recommend', rec);
      btn.classList.toggle('risky', risky);
      btn.classList.toggle('buffered', !!buffered && m.pendingShot === shot);
    });

    var text = adv.text, badge = '', badgeCls = '', lampCls = '';
    if (serveMode) { text = '你的发球 · 选一种旋转，点击立即发出'; badge = '4 选 1'; badgeCls = 'wait'; lampCls = ''; }
    else if (inRally && b && b.lastHit === 'ai') {
      if (buffered) { text = '已预点「' + E.SHOTS[m.pendingShot].name + '」 · 球到自动出手'; badge = '预点成功'; badgeCls = 'good'; lampCls = ''; }
      else if (adv.kind === 'incoming') {
        text = adv.text;
        if (adv.risky && adv.risky.length) { badge = '慎用 ' + adv.risky.map(function (k) { return E.SHOTS[k].name; }).join('/'); badgeCls = 'warn'; lampCls = 'warn'; }
        else { badge = '旋转可控'; badgeCls = 'good'; lampCls = ''; }
      } else { text = '球在飞 · 准备下一拍'; badge = '等待回球'; badgeCls = 'wait'; lampCls = 'wait'; }
    } else if (m.phase === 'ai_serve_wait') { text = '对手发球 · 盯住落台，提前预点球路'; badge = '等待发球'; badgeCls = 'wait'; lampCls = 'wait'; }
    else if (m.phase === 'let_wait') { text = '擦网重发 · 重新准备'; badge = 'LET'; badgeCls = 'wait'; lampCls = 'wait'; }
    else if (m.phase === 'point_over') { text = '这一分结束 · 准备下一球'; badge = ''; lampCls = 'wait'; }
    else if (m.phase === 'match_over') { text = '比赛结束'; badge = ''; lampCls = 'wait'; }
    setText($('#shotHint'), text);
    var tag = $('#spinTag');
    tag.className = 'advice-badge ' + badgeCls;
    tag.hidden = !badge; if (badge) setText(tag, badge);
    $('#adviceLamp').className = 'advice-lamp ' + lampCls;
    setText($('#bufferTip'), buffered ? '已预点 · 球到自动出手' : '接球可提前预点球路');
    $('#bufferTip').style.color = buffered ? '#d8ff4f' : '';
  }

  // 球台拖动微调站位
  var drag = { on: false, id: null, lastX: 0 };
  function bindGameControls() {
    var canvas = $('#gameCanvas');
    canvas.addEventListener('pointerdown', function (e) {
      if (state.screen !== 'game' || state.paused) return;
      drag.on = true; drag.id = e.pointerId; drag.lastX = e.clientX;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.on || e.pointerId !== drag.id) return;
      var m = state.match; if (!m || state.paused) return;
      var dx = e.clientX - drag.lastX; drag.lastX = e.clientX;
      if (dx) m.nudgePlayer(dx / Math.max(260, gameRenderer ? gameRenderer.w : 390) * 1.25);
      e.preventDefault();
    });
    function endDrag(e) { if (drag.on && (e.pointerId === undefined || e.pointerId === drag.id)) { drag.on = false; drag.id = null; } }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('lostpointercapture', endDrag);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ═════════════════════════ 事件绑定 ═════════════════════════
  function bindEvents() {
    // 首次手势初始化音频
    var primeAudio = function () { Sound.ensure(); window.removeEventListener('pointerdown', primeAudio, true); };
    window.addEventListener('pointerdown', primeAudio, true);

    // 首页
    $$('.js-sound').forEach(function (b) { b.addEventListener('click', toggleSound); });
    $$('#diffSeg button').forEach(function (b) { b.addEventListener('click', function () { setDifficulty(Number(b.dataset.diff)); }); });
    $('#btnDraw').addEventListener('click', function () { Sound.play('click'); setScreen('draw'); });
    $('#btnRoster').addEventListener('click', function () { openRoster('M', null, false); Sound.play('click'); });
    $('#btnHow').addEventListener('click', openHow);
    $('#btnShare').addEventListener('click', function () { openShare(); });
    $('#btnUrTeaser').addEventListener('click', function () { openRoster('M', 'wangcq', true); });

    // 抽卡
    $('#btnDrawBack').addEventListener('click', function () { goHome(); });
    $$('.draw-card').forEach(function (c, i) { c.addEventListener('click', function () { if (!state.drawRevealed) flipCard(i); }); });
    $('#btnFight').addEventListener('click', function () {
      if (!state.drawRevealed) return;
      var p = state.drawCards[state.drawPick]; if (p) startMatch(p);
    });
    $('#btnRedraw').addEventListener('click', redraw);

    // 图鉴
    $('#btnRosterBack').addEventListener('click', function () { goHome(); });
    $('#rosterTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-gender]'); if (!btn) return;
      if (state.rosterGender === btn.dataset.gender) return;
      state.rosterGender = btn.dataset.gender;
      var list = DATA.PLAYERS.filter(function (p) { return p.gender === state.rosterGender; });
      if (!list.some(function (p) { return p.id === state.rosterSelectedId; })) state.rosterSelectedId = list[0].id;
      renderRoster(); Sound.play('click');
    });
    $('#rosterGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('.roster-card'); if (!btn) return;
      selectRosterPlayer(btn.dataset.id, true);
    });
    $('#btnRosterUR').addEventListener('click', function () {
      triggerRosterURShow();
    });
    $('#rosterUrBanner').addEventListener('click', triggerRosterURShow);
    $('#btnChallenge').addEventListener('click', function () {
      var p = DATA.BY_ID[state.rosterSelectedId]; if (p) startMatch(p);
    });

    // 玩法说明
    $('#btnHowClose').addEventListener('click', closeHow);
    $('#btnHowDone').addEventListener('click', function () { closeHow(); Sound.play('click'); setScreen('draw'); });
    $('#howTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-how]'); if (!btn) return;
      renderHow(btn.dataset.how); Sound.play('click');
    });
    $('#howModal').addEventListener('click', function (e) { if (e.target === $('#howModal')) closeHow(); });

    // 分享
    $('#btnShareClose').addEventListener('click', closeShare);
    $('#shareModal').addEventListener('click', function (e) { if (e.target === $('#shareModal')) closeShare(); });
    $('#btnCopyLink').addEventListener('click', copyLink);
    $('#btnUseShare').addEventListener('click', useSystemShare);
    $('#btnResultShare').addEventListener('click', function () {
      if (!state.match) return;
      var win = state.match.matchWinner === 'player';
      var opp = state.match.opponent;
      var line = win ? ('我在《旋球十一》里 ' + state.match.scores.player + ':' + state.match.scores.ai + ' 击败了' + opp.name + '，来抽卡挑战我！') : ('我在《旋球十一》里和' + opp.name + '打到 ' + state.match.scores.player + ':' + state.match.scores.ai + '，差一点就赢了。来试试你能抽到谁？');
      openShare(line + ' ');
    });

    // 比赛
    $('#btnGamePause').addEventListener('click', function () { openPause(false); });
    $('#btnResume').addEventListener('click', resumeGame);
    $('#btnRestart').addEventListener('click', restartMatch);
    $('#btnQuitMatch').addEventListener('click', quitMatch);
    $('#pauseModal').addEventListener('click', function (e) { if (e.target === $('#pauseModal')) resumeGame(); });
    $('#btnRematch').addEventListener('click', function () { if (state.opponent) startMatch(state.opponent); });
    $('#btnMatchDraw').addEventListener('click', function () {
      $('#matchResult').hidden = true; state.match = null; state.paused = true; state.matchOverShown = false;
      setScreen('draw'); Sound.play('click');
    });
    $('#btnMatchHome').addEventListener('click', function () { $('#matchResult').hidden = true; state.match = null; state.paused = true; setScreen('home'); Sound.play('click'); });
    $$('.shot-btn').forEach(function (btn) {
      btn.addEventListener('pointerdown', function (e) {
        if (btn.disabled) return;
        e.preventDefault(); pressShot(btn.dataset.shot);
      });
      btn.addEventListener('click', function (e) { if (e.detail === 0) pressShot(btn.dataset.shot); });
    });
    bindGameControls();

    // UR 秀点击 / Escape
    $('#urShowcase').addEventListener('click', function () { if (UR.open) UR.hide(); });
    document.addEventListener('keydown', function (e) {
      if (UR.open) {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); UR.hide(); }
        return;
      }
      var howOpen = !$('#howModal').hidden, shareOpen = !$('#shareModal').hidden;
      if (e.key === 'Escape') {
        if (howOpen) { closeHow(); return; }
        if (shareOpen) { closeShare(); return; }
        if (state.screen === 'game' && state.match && !state.matchOverShown) {
          if (state.pauseOpen) resumeGame(); else openPause(false); return;
        }
        if (state.screen === 'draw' || state.screen === 'roster') { goHome(); return; }
      }
      if (state.screen !== 'game' || !state.match || state.paused || state.matchOverShown) return;
      if (howOpen || shareOpen) return;
      if (e.repeat) return;
      var map = { '1': 'drive', '2': 'loop', '3': 'chop', '4': 'left', '5': 'right' };
      if (map[e.key]) { e.preventDefault(); pressShot(map[e.key]); return; }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        var m = state.match;
        pressShot(m.phase === 'serve_wait' ? 'loop' : 'loop');
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); state.match.nudgePlayer(-0.09); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); state.match.nudgePlayer(0.09); return; }
      if (e.key === 'p' || e.key === 'P') { e.preventDefault(); openPause(false); return; }
    });

    // 尺寸变化
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', function () { setTimeout(onResize, 160); });
    if (window.ResizeObserver) {
      try { new ResizeObserver(onResize).observe(app); } catch (e) { /* ignore */ }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.screen === 'game' && state.match && !state.matchOverShown && state.match.phase !== 'match_over') openPause(true);
    });
  }
  function onResize() {
    FX.resize(); UR.resize();
    if (gameRenderer) { syncGameLayout(); }
  }

  // ═════════════════════════ 主循环 ═════════════════════════
  var lastTime = 0, acc = 0, engineStep = 1 / 120;
  function frame(now) {
    var dt = lastTime ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 0.016;
    lastTime = now;
    FX.update(dt);
    UR.update(dt);
    if (state.screen === 'home') {
      R.drawHero($('#heroCanvas'), now / 1000, DATA.BY_ID.wangcq);
    } else if (state.screen === 'game' && state.match) {
      var m = state.match;
      if (!state.paused) {
        acc += dt;
        var steps = 0;
        while (acc >= engineStep && steps < 8 && !state.paused) {
          acc -= engineStep; steps++;
          m.update(engineStep);
          handleEngineEvents(m.drainEvents());
        }
        if (steps >= 8) acc = 0;
      }
      if (!gameRenderer) gameRenderer = new R.GameRenderer($('#gameCanvas'));
      gameRenderer.draw(m, state.paused ? 0 : dt);
      updateGameUI(state.paused ? 0 : dt);
    }
    FX.draw();
    requestAnimationFrame(frame);
  }

  // ═════════════════════════ 启动 ═════════════════════════
  function init() {
    // 读取生涯
    var saved = storeGet('spin11.career', null);
    if (saved && typeof saved === 'object') {
      state.career = { played: Number(saved.played) || 0, wins: Array.isArray(saved.wins) ? saved.wins : [], bestRally: Number(saved.bestRally) || 0 };
    }
    updateSoundButtons(); setDifficulty(1, true); updateCareerUI();
    FX.init(); UR.init();
    // 准备首屏
    renderRoster();
    bindEvents();
    onResize();
    lastTime = 0;
    requestAnimationFrame(frame);
  }

  // 暴露少量调试 / 自动化测试入口（不影响正常玩法）
  window.__spin11 = {
    state: state, DATA: DATA, Engine: E, Sound: Sound, FX: FX, UR: UR,
    startMatch: startMatch, setScreen: setScreen, prepareDraw: prepareDraw, flipCard: flipCard,
    selectRosterPlayer: selectRosterPlayer, openRoster: openRoster, openPause: openPause, resumeGame: resumeGame,
    pressShot: pressShot, getRenderer: function () { return gameRenderer; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
