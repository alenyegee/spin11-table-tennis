/* SPIN 11 · 抽卡专属特效
 * 每位选手拥有独立的粒子形状、主题色、光环数量与登场秀时长；
 * 华丽程度由 fx.power（排名 1→10 对应 10→1）决定，隐藏彩蛋为 power 12 / UR。
 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;

  function rgba(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // 所有形状都以 (0,0) 为中心绘制，调用方负责 translate / rotate / fillStyle / strokeStyle。
  function drawParticleShape(ctx, shape, s) {
    var i, a, x, y;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (shape) {
      case 'star':
        ctx.beginPath();
        for (i = 0; i < 10; i++) {
          a = -Math.PI / 2 + i * Math.PI / 5; var rr = i % 2 === 0 ? s * 1.9 : s * 0.78;
          x = Math.cos(a) * rr; y = Math.sin(a) * rr; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill(); break;
      case 'spark':
        ctx.beginPath();
        ctx.moveTo(0, -s * 2.35); ctx.quadraticCurveTo(s * .28, -s * .28, s * 2.35, 0);
        ctx.quadraticCurveTo(s * .28, s * .28, 0, s * 2.35); ctx.quadraticCurveTo(-s * .28, s * .28, -s * 2.35, 0);
        ctx.quadraticCurveTo(-s * .28, -s * .28, 0, -s * 2.35); ctx.fill(); break;
      case 'diamond':
        ctx.beginPath(); ctx.moveTo(0, -s * 1.9); ctx.lineTo(s * 1.15, 0); ctx.lineTo(0, s * 1.9); ctx.lineTo(-s * 1.15, 0); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(.6, s * .16); ctx.beginPath(); ctx.moveTo(0, -s * 1.25); ctx.lineTo(s * .58, 0); ctx.lineTo(0, s * .9); ctx.stroke(); ctx.restore(); break;
      case 'bolt':
        ctx.beginPath(); ctx.moveTo(s * .35, -s * 2.2); ctx.lineTo(-s * 1.05, s * .15); ctx.lineTo(-s * .12, s * .15); ctx.lineTo(-s * .5, s * 2.3); ctx.lineTo(s * 1.1, -s * .3); ctx.lineTo(s * .18, -s * .3); ctx.closePath(); ctx.fill(); break;
      case 'flame':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.25); ctx.bezierCurveTo(s * 1.35, -s * .8, s * 1.35, s * .55, s * .58, s * 1.45); ctx.bezierCurveTo(s * .25, s * 1.85, -s * .25, s * 1.85, -s * .58, s * 1.45); ctx.bezierCurveTo(-s * 1.35, s * .55, -s * 1.35, -s * .8, 0, -s * 2.25); ctx.fill();
        ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.moveTo(0, -s * .75); ctx.bezierCurveTo(s * .65, s * .05, s * .5, s * .9, 0, s * 1.3); ctx.bezierCurveTo(-s * .5, s * .9, -s * .65, s * .05, 0, -s * .75); ctx.fill(); ctx.restore(); break;
      case 'leaf':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.1); ctx.quadraticCurveTo(s * 2.05, -s * .65, 0, s * 1.8); ctx.quadraticCurveTo(-s * 2.05, -s * .65, 0, -s * 2.1); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = Math.max(.6, s * .16); ctx.beginPath(); ctx.moveTo(0, -s * 1.5); ctx.lineTo(0, s * 1.65); ctx.stroke(); ctx.restore(); break;
      case 'crystal':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.35); ctx.lineTo(s * .95, -s * .65); ctx.lineTo(s * .62, s * 1.65); ctx.lineTo(0, s * 2.25); ctx.lineTo(-s * .62, s * 1.65); ctx.lineTo(-s * .95, -s * .65); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = Math.max(.6, s * .14); ctx.beginPath(); ctx.moveTo(0, -s * 2.15); ctx.lineTo(-s * .35, s * 1.45); ctx.lineTo(s * .3, s * .2); ctx.stroke(); ctx.restore(); break;
      case 'bubble':
        ctx.save(); ctx.lineWidth = Math.max(.7, s * .28); ctx.beginPath(); ctx.arc(0, 0, s * 1.45, 0, TAU); ctx.stroke();
        ctx.lineWidth = Math.max(.6, s * .18); ctx.beginPath(); ctx.arc(s * .38, -s * .4, s * .42, Math.PI * 1.05, Math.PI * 1.65); ctx.stroke(); ctx.restore(); break;
      case 'hex':
        ctx.beginPath(); for (i = 0; i < 6; i++) { a = Math.PI / 6 + i * Math.PI / 3; x = Math.cos(a) * s * 1.75; y = Math.sin(a) * s * 1.75; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath(); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = Math.max(.6, s * .15); ctx.beginPath(); ctx.arc(0, 0, s * .8, 0, TAU); ctx.stroke(); ctx.restore(); break;
      case 'feather':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.35); ctx.quadraticCurveTo(s * 1.35, -s * .7, 0, s * 1.8); ctx.quadraticCurveTo(-s * 1.35, -s * .7, 0, -s * 2.35); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.56)'; ctx.lineWidth = Math.max(.6, s * .14); ctx.beginPath(); ctx.moveTo(0, -s * 1.95); ctx.lineTo(s * .12, s * 2.35); ctx.moveTo(0, -s * .35); ctx.lineTo(s * .68, -s * .92); ctx.moveTo(0, s * .35); ctx.lineTo(-s * .56, -s * .14); ctx.stroke(); ctx.restore(); break;
      case 'butterfly':
        ctx.save(); ctx.beginPath(); ctx.ellipse(-s * .92, -s * .35, s * 1.05, s * .78, -.55, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * .92, -s * .35, s * 1.05, s * .78, .55, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(-s * .68, s * .72, s * .68, s * .5, .35, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * .68, s * .72, s * .68, s * .5, -.35, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.68)'; ctx.beginPath(); ctx.ellipse(0, s * .05, s * .16, s * 1.15, 0, 0, TAU); ctx.fill(); ctx.restore(); break;
      case 'shard':
        ctx.beginPath(); ctx.moveTo(-s * .15, -s * 2.25); ctx.lineTo(s * 1.35, s * .45); ctx.lineTo(-s * .72, s * 1.95); ctx.lineTo(-s * .95, -s * .25); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.46)'; ctx.lineWidth = Math.max(.5, s * .13); ctx.beginPath(); ctx.moveTo(-s * .15, -s * 2.05); ctx.lineTo(-s * .42, s * .85); ctx.stroke(); ctx.restore(); break;
      case 'cross':
        ctx.beginPath(); ctx.moveTo(-s * .43, -s * 1.95); ctx.lineTo(s * .43, -s * 1.95); ctx.lineTo(s * .43, -s * .43); ctx.lineTo(s * 1.95, -s * .43); ctx.lineTo(s * 1.95, s * .43); ctx.lineTo(s * .43, s * .43); ctx.lineTo(s * .43, s * 1.95); ctx.lineTo(-s * .43, s * 1.95); ctx.lineTo(-s * .43, s * .43); ctx.lineTo(-s * 1.95, s * .43); ctx.lineTo(-s * 1.95, -s * .43); ctx.lineTo(-s * .43, -s * .43); ctx.closePath(); ctx.fill(); break;
      case 'snow':
        ctx.save(); ctx.lineWidth = Math.max(.7, s * .3);
        for (i = 0; i < 6; i++) {
          a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s * 2.15, Math.sin(a) * s * 2.15); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 1.15, Math.sin(a) * s * 1.15); ctx.lineTo(Math.cos(a + .65) * s * 1.62, Math.sin(a + .65) * s * 1.62); ctx.moveTo(Math.cos(a) * s * 1.15, Math.sin(a) * s * 1.15); ctx.lineTo(Math.cos(a - .65) * s * 1.62, Math.sin(a - .65) * s * 1.62); ctx.stroke();
        }
        ctx.restore(); break;
      case 'heart':
        ctx.beginPath(); ctx.moveTo(0, s * 1.95); ctx.bezierCurveTo(-s * 2.55, s * .15, -s * 1.5, -s * 1.95, 0, -s * .62); ctx.bezierCurveTo(s * 1.5, -s * 1.95, s * 2.55, s * .15, 0, s * 1.95); ctx.fill(); break;
      case 'ring':
        ctx.save(); ctx.lineWidth = Math.max(.8, s * .43); ctx.beginPath(); ctx.ellipse(0, 0, s * 1.55, s * 1.2, 0, 0, TAU); ctx.stroke(); ctx.restore(); break;
      case 'note':
        ctx.save(); ctx.beginPath(); ctx.ellipse(-s * .62, s * 1.15, s * .85, s * .62, -.28, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.rect(s * .02, -s * 2.25, s * .32, s * 3.35); ctx.fill(); ctx.beginPath(); ctx.moveTo(s * .3, -s * 2.25); ctx.quadraticCurveTo(s * 1.8, -s * 1.85, s * 1.35, -s * .55); ctx.quadraticCurveTo(s * 1.1, -s * 1.35, s * .3, -s * 1.5); ctx.closePath(); ctx.fill(); ctx.restore(); break;
      case 'tri':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.05); ctx.lineTo(s * 1.85, s * 1.25); ctx.lineTo(-s * 1.85, s * 1.25); ctx.closePath(); ctx.fill(); break;
      case 'petal':
        ctx.beginPath(); ctx.moveTo(0, -s * 2.15); ctx.bezierCurveTo(s * 1.6, -s * 1.35, s * 1.5, s * .95, 0, s * 2.05); ctx.bezierCurveTo(-s * 1.5, s * .95, -s * 1.6, -s * 1.35, 0, -s * 2.15); ctx.fill(); break;
      case 'ribbon':
        ctx.fillRect(-s * .58, -s * 1.55, s * 1.16, s * 3.1); break;
      case 'dot':
      default:
        ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.fill(); break;
    }
  }

  // ───────────────────────── 通用抽卡爆闪层（位于卡牌上方） ─────────────────────────
  function createFX(deps) {
    var app = deps.app;
    return {
      canvas: document.getElementById('fxCanvas'), ctx: null, w: 390, h: 844, dpr: 1,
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
      burst: function (x, y, fx, opts) {
        opts = opts || {};
        var special = !!fx.special;
        var count = Math.round((15 + fx.power * 6.5) * (special ? 1.36 : 1) * (opts.scale || 1));
        var colors = [fx.colors[0], fx.colors[1], fx.colors[2], '#ffffff'];
        for (var i = 0; i < count; i++) {
          var a = Math.random() * TAU;
          var sp = 65 + Math.random() * (special ? 480 : 125 + fx.power * 30);
          var life = 0.5 + Math.random() * (special ? 1.15 : 0.45 + fx.power * 0.035);
          this.particles.push({
            x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 45,
            life: life, max: life, size: 1.5 + Math.random() * (special ? 3.2 : 1.6 + fx.power * 0.08),
            color: colors[Math.floor(Math.random() * colors.length)], grav: special ? 140 : 205,
            drag: 1.85, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, shape: fx.shape
          });
        }
        var nRings = special ? 3 : (fx.power >= 9 ? 3 : fx.power >= 6 ? 2 : 1);
        for (var k = 0; k < nRings; k++) {
          this.rings.push({ x: x, y: y, r: 8 + k * 4, vr: (special ? 470 : 240 + fx.power * 22) * (1 - k * .17), life: 0.62 + k * .12, max: 0.62 + k * .12, lw: special ? 3 : 2, color: fx.colors[k % 2 === 0 ? 1 : 0] });
        }
        this.glows.push({ x: x, y: y, life: special ? 0.78 : 0.55, max: special ? 0.78 : 0.55, radius: special ? 290 : 100 + fx.power * 16, color: fx.colors[1] });
      },
      playPull: function (player, rect, opts) {
        this.resize();
        var fx = player.fx, o = this.originOf(rect);
        this.burst(o.x, o.y, fx, opts || {});
        if (fx.special || fx.power >= 8) {
          if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(fx.special ? [22, 34, 24, 55, 70] : [12, 24, 34]); } catch (e) { /* ignore */ } }
        }
      },
      confetti: function (win, special) {
        this.resize();
        var cols = win
          ? (special ? ['#ffe7a1', '#ffc75a', '#fff5d2', '#eea73a', '#d8ff4f'] : ['#d8ff4f', '#5ce4ff', '#ffffff', '#9bea7e', '#ffe08a'])
          : ['#7694a9', '#a8bfcf', '#55758d', '#c4d9e8', '#ff9f78'];
        var count = win ? (special ? 110 : 82) : 28;
        for (var i = 0; i < count; i++) {
          var life = 2.0 + Math.random() * 1.6;
          this.particles.push({
            x: this.w * (0.05 + Math.random() * 0.9), y: -12 - Math.random() * this.h * 0.2,
            vx: (Math.random() - 0.5) * 150, vy: 100 + Math.random() * 220,
            life: life, max: life, size: 3.2 + Math.random() * 4.3, color: cols[Math.floor(Math.random() * cols.length)],
            grav: 170, drag: 0.55, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10, shape: 'ribbon'
          });
        }
      },
      update: function (dt) {
        var p, i;
        for (i = this.particles.length - 1; i >= 0; i--) {
          p = this.particles[i]; p.life -= dt;
          if (p.life <= 0) { this.particles.splice(i, 1); continue; }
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
          var g = this.glows[i], gt = Math.max(0, Math.min(1, g.life / g.max));
          var gr = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.radius * (0.65 + 0.35 * (1 - gt)));
          gr.addColorStop(0, rgba(g.color, 0.46 * gt)); gr.addColorStop(0.45, rgba(g.color, 0.14 * gt)); gr.addColorStop(1, rgba(g.color, 0));
          ctx.fillStyle = gr; ctx.fillRect(0, 0, this.w, this.h);
        }
        for (i = 0; i < this.rings.length; i++) {
          var r = this.rings[i], rt = Math.max(0, Math.min(1, r.life / r.max));
          ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU);
          ctx.strokeStyle = rgba(r.color, 0.75 * rt); ctx.lineWidth = r.lw * (0.4 + rt * 0.6); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < this.particles.length; i++) {
          var p = this.particles[i], t = Math.max(0, Math.min(1, p.life / p.max));
          ctx.globalAlpha = Math.min(1, t * 1.9);
          ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          drawParticleShape(ctx, p.shape, p.size * (0.6 + t * 0.55));
          ctx.restore();
        }
        ctx.restore();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    };
  }

  // ───────────────────────── 专属登场秀（抽中后的全屏演出） ─────────────────────────
  function createShowcase(deps) {
    var app = deps.app, Sound = deps.Sound, photoOf = deps.photoOf;
    return {
      overlay: document.getElementById('pullShowcase'), canvas: document.getElementById('psSpark'), ctx: null,
      w: 390, h: 844, dpr: 1, open: false, leaving: false, age: 0, acc: 0, waveTimer: 0,
      particles: [], autoTimer: null, leaveTimer: null, restoreFocus: null, onDone: null, player: null,
      init: function () {
        this.ctx = this.canvas.getContext('2d');
        this.overlay.setAttribute('tabindex', '-1');
        var img = document.getElementById('psPhoto');
        img.addEventListener('error', function () { this.style.display = 'none'; });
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
      fill: function (p) {
        var fx = p.fx, o = this.overlay, $id = function (id) { return document.getElementById(id); };
        o.style.setProperty('--fx-a', fx.colors[0]); o.style.setProperty('--fx-b', fx.colors[1]); o.style.setProperty('--fx-c', fx.colors[2]); o.style.setProperty('--fx-deep', fx.deep);
        o.dataset.tier = fx.tier; o.dataset.power = String(fx.power); o.dataset.rays = fx.rays ? '1' : '0'; o.dataset.scan = (fx.special || fx.power >= 7) ? '1' : '0';
        o.setAttribute('aria-label', p.name + ' 专属登场：' + fx.title);
        $id('psPattern').dataset.pattern = fx.pattern;
        $id('psPattern').style.opacity = String(fx.special ? 1 : 0.48 + fx.power * 0.045);
        var big = $id('psBigType'); big.hidden = !(fx.special || fx.power >= 7); big.textContent = fx.special ? 'UR' : ('0' + p.rank);
        $id('psSigil').textContent = fx.sigil;
        var rings = $id('psRings'), n = fx.special ? 3 : (fx.power >= 9 ? 3 : fx.power >= 6 ? 2 : 1);
        rings.innerHTML = ''; for (var i = 0; i < n; i++) rings.appendChild(document.createElement('i'));
        var kicker = fx.special ? 'HIDDEN EASTER EGG · 隐藏彩蛋降临' : fx.power >= 9 ? 'LEGENDARY ENTRY · 至尊登场' : fx.power >= 7 ? 'WORLD TOP 10 · 星耀登场' : fx.tier === 'SR+' ? 'WORLD TOP 10 · 专属登场' : 'WORLD TOP 10 · 新星登场';
        $id('psKicker').textContent = kicker;
        $id('psPhoto').style.display = '';
        $id('psPhoto').src = photoOf(p) || '';
        $id('psPhoto').alt = p.name;
        $id('psTier').textContent = fx.tier;
        $id('psRank').textContent = '#' + (p.rank < 10 ? '0' : '') + p.rank;
        $id('psCardName').textContent = p.name;
        $id('psCardEn').textContent = p.en.toUpperCase() + ' · ' + p.country;
        $id('psEmblem').textContent = fx.sigil;
        $id('psTitle').textContent = fx.title;
        $id('psName').textContent = p.name;
        $id('psMeta').textContent = (p.gender === 'M' ? '男单' : '女单') + '世界第 ' + p.rank + ' · ' + p.styleName + ' · ' + fx.title;
        $id('psAnnounce').textContent = (fx.special ? '隐藏彩蛋降临，UR，' : '') + p.name + '，' + (p.gender === 'M' ? '男单' : '女单') + '世界第 ' + p.rank + '，' + fx.title + '。';
      },
      addParticle: function (x, y, vx, vy, life, size, shape, color, grav) {
        this.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, shape: shape, color: color, grav: grav, drag: 1.1, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 5 });
      },
      burst: function (count) {
        var fx = this.player.fx, cols = [fx.colors[0], fx.colors[1], fx.colors[2], '#ffffff'];
        for (var i = 0; i < count; i++) {
          var a = Math.random() * TAU, sp = 105 + Math.random() * (fx.special ? 480 : 160 + fx.power * 28);
          this.addParticle(this.w * .5, this.h * .43, Math.cos(a) * sp, Math.sin(a) * sp - 40, 0.85 + Math.random() * (fx.special ? 1.2 : 0.65 + fx.power * 0.03), 1.2 + Math.random() * (fx.special ? 2.8 : 1.4 + fx.power * 0.06), fx.shape, cols[Math.floor(Math.random() * cols.length)], fx.special ? 120 : 170);
        }
      },
      spawnAmbient: function () {
        var fx = this.player.fx, cols = [fx.colors[0], fx.colors[1], fx.colors[2]];
        var r = Math.random(), x, y;
        if (r < .56) { x = Math.random() * this.w; y = this.h * (.78 + Math.random() * .25); }
        else if (r < .78) { x = -8; y = Math.random() * this.h * .9; }
        else { x = this.w + 8; y = Math.random() * this.h * .9; }
        this.addParticle(x, y, (Math.random() - .5) * 36, -(28 + Math.random() * (55 + fx.power * 8)), 1.25 + Math.random() * 1.5, 0.75 + Math.random() * (1.2 + fx.power * .1), fx.shape, cols[Math.floor(Math.random() * cols.length)], -8);
      },
      show: function (player, opts) {
        opts = opts || {};
        if (this.open) return;
        this.player = player; this.fill(player); this.resize();
        this.particles = []; this.age = 0; this.acc = 0; this.waveTimer = 0;
        this.overlay.hidden = false;
        this.overlay.classList.remove('show', 'leaving');
        void this.overlay.offsetWidth;
        this.overlay.classList.add('show');
        this.open = true; this.leaving = false;
        this.restoreFocus = document.activeElement;
        this.onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
        var fx = player.fx;
        this.burst(fx.special ? 105 : 20 + fx.power * 6);
        Sound.play('pull', { player: player });
        if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(fx.special ? [22, 34, 24, 55, 70] : fx.power >= 8 ? [12, 22, 34] : 10); } catch (e) { /* ignore */ } }
        clearTimeout(this.autoTimer); clearTimeout(this.leaveTimer);
        var self = this, duration = opts.duration || fx.seconds;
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
          self.overlay.hidden = true; self.overlay.classList.remove('leaving'); self.leaving = false;
          if (self.restoreFocus && self.restoreFocus.focus) { try { self.restoreFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
          if (typeof self.onDone === 'function') { var fn = self.onDone; self.onDone = null; fn(); }
          if (typeof cb === 'function') cb();
        }, 310);
      },
      closeImmediate: function () {
        clearTimeout(this.autoTimer); clearTimeout(this.leaveTimer);
        this.open = false; this.leaving = false; this.particles = [];
        this.overlay.hidden = true; this.overlay.classList.remove('show', 'leaving');
        if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
      },
      update: function (dt) {
        if (!this.open || !this.ctx || !this.player) return;
        var fx = this.player.fx, dur = (fx.seconds || 3000) / 1000;
        this.age += dt;
        var rate = fx.special ? 92 : 16 + fx.power * 5.2;
        this.acc += dt * rate;
        while (this.acc >= 1) { this.acc -= 1; if (this.particles.length < 430) this.spawnAmbient(); }
        if ((fx.special || fx.power >= 7) && this.age < Math.min(dur * .8, 3.4)) {
          this.waveTimer += dt;
          var waveEvery = fx.special ? .62 : .9;
          if (this.waveTimer >= waveEvery) { this.waveTimer = 0; this.burst(fx.special ? 22 : 10 + fx.power); }
        }
        var ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, this.w, this.h);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (var i = this.particles.length - 1; i >= 0; i--) {
          var p = this.particles[i]; p.life -= dt;
          if (p.life <= 0) { this.particles.splice(i, 1); continue; }
          p.vy += p.grav * dt; p.vx *= Math.exp(-p.drag * dt);
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          var t = Math.max(0, Math.min(1, p.life / p.max));
          var a = Math.min(1, t * 2.5) * (0.66 + 0.34 * Math.pow(Math.sin(this.age * 2.7 + p.rot), 2));
          ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          drawParticleShape(ctx, p.shape, p.size * (0.62 + t * 0.48));
          ctx.restore();
        }
        ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    };
  }

  root.SpinFXKit = { createFX: createFX, createShowcase: createShowcase, drawParticleShape: drawParticleShape };
})(typeof globalThis !== 'undefined' ? globalThis : this);
