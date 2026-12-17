/* SPIN 11 · 旋球十一 — 界面 / 真人抽卡 / 专属登场秀 / 音效 / 比赛循环 */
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
      } else if (name === 'pull') {
        // 每位选手一套独立的音符动机 + 音色 + 节奏；排名越高，层次越丰富。
        var pl = opts.player, fxo = pl.fx, sp = !!fxo.special;
        notes = fxo.notes;
        if (sp) {
          this.tone(64, 0.95, 'sine', 0.17, 32);
          this.tone(130.81, 0.9, 'triangle', 0.055, null, 0.04);
        } else if (fxo.power >= 7) {
          this.tone(82.41, 0.55, 'sine', 0.08, 50);
        }
        for (i = 0; i < notes.length; i++) {
          var delay = 0.06 + i * fxo.tempo;
          this.tone(notes[i], sp ? 0.72 : 0.36 + fxo.power * 0.012, fxo.wave || 'triangle', sp ? 0.05 : 0.046, null, delay);
          if (fxo.power >= 5 || sp) this.tone(notes[i] * 2, sp ? 0.48 : 0.32, 'sine', sp ? 0.018 : 0.017, null, delay + 0.035);
          if (sp && i < 5) this.tone(notes[i] / 2, 0.6, 'sine', 0.028, null, delay);
        }
        if (fxo.power >= 4 || sp) this.noise(sp ? 1.0 : 0.3 + fxo.power * 0.045, sp ? 0.055 : 0.023 + fxo.power * 0.0022, 3000 + fxo.power * 240, 0.8, 0.03);
        if (fxo.power >= 8 || sp) {
          var hi = notes[notes.length - 1] * 2;
          this.tone(hi, 0.48, 'sine', 0.02, null, 0.08 + notes.length * fxo.tempo + 0.08);
          if (sp) {
            this.tone(hi * 1.25, 0.55, 'sine', 0.018, null, 1.15);
            this.tone(hi * 1.5, 0.62, 'sine', 0.015, null, 1.32);
            this.tone(hi * 2, 0.7, 'sine', 0.012, null, 1.5);
            this.noise(0.95, 0.045, 6500, 0.8, 0.2);
          }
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
      } else if (name === 'skillWang') {
        this.noise(0.34, 0.09, 820, 0.7);
        this.tone(98, 0.55, 'sawtooth', 0.065, 48);
        this.tone(250, 0.38, 'triangle', 0.055, 980);
        this.noise(0.5, 0.045, 5200, 0.8, 0.15);
      } else if (name === 'skillSword') {
        this.tone(1480, 0.32, 'triangle', 0.052, 2350);
        this.tone(880, 0.2, 'sine', 0.048, 1320);
        this.noise(0.28, 0.038, 5200, 1.2);
        this.tone(210, 0.24, 'sine', 0.035, 105);
      } else if (name === 'skillHide') {
        this.noise(0.22, 0.048, 900, 1.0);
        this.tone(360, 0.18, 'sine', 0.052, 720);
        this.tone(720, 0.2, 'triangle', 0.03, 1180, 0.12);
      } else if (name === 'skillFail') {
        this.noise(0.15, 0.045, 520, 0.7);
        this.tone(360, 0.22, 'sine', 0.05, 175);
      } else if (name === 'whoosh') {
        this.noise(0.34, 0.04, 700, 0.7, 0, 'highpass');
        this.tone(250, 0.28, 'sine', 0.035, 820);
      }
    }
  };
  Sound.on = state.soundOn = storeGet('spin11.sound', true) !== false;

  // ═════════════════════════ 真人头像 / 专属特效实例 ═════════════════════════
  function photoOf(p) { return (window.TTPhotos && window.TTPhotos[p.id]) || ''; }
  function tierClass(tier) { return 'tier-' + String(tier).replace('+', 'P'); }
  function tierTagClass(tier) { return 't-' + String(tier).replace('+', 'P'); }

  // FX 与 Showcase 由 src/effects.js 提供；每种特效按选手的 fx 主题独立绘制。
  var FX = window.SpinFXKit.createFX({ app: app, Sound: Sound });
  var Showcase = window.SpinFXKit.createShowcase({ app: app, Sound: Sound, photoOf: photoOf });

  // ═════════════════════════ 技能得分动画（仅王之爆冲 / 将军拔剑命中时播放） ═════════════════════════
  var SKILL_CINEMA_META = {
    wang: { title: '王之爆冲', sub: 'WANG BLAST', result: '直接得分！' },
    jiang: { title: '将军拔剑', sub: "GENERAL'S SWORD", result: '一剑封喉 · 直接得分！' }
  };
  var SkillCinema = {
    overlay: $('#skillCinema'), video: $('#skillVideo'), titleEl: $('#scTitle'), subEl: $('#scSub'), resultEl: $('#scResult'),
    tapTitleEl: $('#scTapTitle'), tapNoteEl: $('#scTapNote'), skipEl: $('#scSkip'), closeBtn: $('#scClose'),
    open: false, key: null, loadedUrl: null, restoreFocus: null, safetyTimer: null, watchTimer: null, openedAt: 0,
    needsTap: false, fallbackTried: false, attemptToken: 0,
    init: function () {
      var self = this;
      this.video.addEventListener('ended', function () { if (self.open) self.finish(); });
      this.video.addEventListener('playing', function () { if (self.open) self.markPlaying(); });
      this.video.addEventListener('error', function () { self.onVideoError(); });
      this.overlay.addEventListener('click', function (e) {
        if (!self.open) return;
        // 触屏上技能按钮的 pointerdown 会同步打开本层，同一手势随后的 click 可能落到遮罩上；
        // 刚打开的一小段时间内忽略遮罩点击，避免动画被“自己这一下”立刻跳过。
        if (performance.now() - self.openedAt < 260) return;
        if (self.needsTap) { e.preventDefault(); self.resumeFromTap(); }
        else self.finish();
      });
      if (this.closeBtn) this.closeBtn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (self.open) self.finish();
      });
    },
    sourceFor: function (key, fallback) {
      var map = fallback ? window.TTSkillVideosFallback : window.TTSkillVideos;
      return (map && map[key]) || '';
    },
    play: function (key) {
      var meta = SKILL_CINEMA_META[key];
      var src = this.sourceFor(key, false) || this.sourceFor(key, true);
      if (!meta || !src) return false;
      if (this.open) this.finish();
      this.key = key; this.open = true; this.needsTap = false; this.fallbackTried = false;
      this.attemptToken++;
      var openToken = this.attemptToken;
      this.overlay.dataset.skill = key;
      this.overlay.setAttribute('aria-label', meta.title + ' 技能得分动画');
      this.titleEl.textContent = meta.title; this.subEl.textContent = meta.sub; this.resultEl.textContent = meta.result;
      if (this.skipEl) this.skipEl.textContent = '点击任意处跳过 →';
      this.overlay.classList.remove('needs-tap', 'load-error');
      this.overlay.hidden = false; void this.overlay.offsetWidth; this.overlay.classList.add('show');
      this.openedAt = performance.now();
      this.restoreFocus = document.activeElement;
      var video = this.video;
      var self = this;
      this.loadSource(src);
      this.tryPlay(this.attemptToken);
      clearTimeout(this.safetyTimer);
      this.safetyTimer = setTimeout(function () {
        if (self.open && openToken === self.attemptToken) self.finish();
      }, 18000);
      try { this.overlay.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      return true;
    },
    loadSource: function (src) {
      this.loadedUrl = src;
      try { this.video.src = src; this.video.load(); } catch (err) { /* ignore */ }
    },
    tryPlay: function (token) {
      var self = this, video = this.video;
      if (!this.open || token !== this.attemptToken) return;
      this.needsTap = false; this.overlay.classList.remove('needs-tap');
      video.muted = !state.soundOn;
      var attempt = null;
      try { attempt = video.play(); } catch (err) { attempt = null; }
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(function () {
          if (self.open && token === self.attemptToken) self.markPlaying();
        }, function () {
          if (!self.open || token !== self.attemptToken) return;
          // 带声起播被拦截：先静音重试；仍被拦截则显示“轻触播放”，绝不静默跳过动画。
          if (!video.muted) {
            video.muted = true;
            var retry = null;
            try { retry = video.play(); } catch (err) { retry = null; }
            if (retry && typeof retry.then === 'function') {
              retry.then(function () { if (self.open && token === self.attemptToken) self.markPlaying(); },
                function () { if (self.open && token === self.attemptToken) self.showTap(); });
            }
          } else {
            self.showTap();
          }
        });
      }
      // 一些旧版微信 X5 不返回 Promise，也没有及时起播：给出轻触提示而不是直接关掉。
      clearTimeout(this.watchTimer);
      this.watchTimer = setTimeout(function () {
        if (self.open && token === self.attemptToken && video.paused && !self.needsTap) self.showTap();
      }, 2800);
    },
    markPlaying: function () {
      this.needsTap = false;
      this.overlay.classList.remove('needs-tap', 'load-error');
      if (this.skipEl) this.skipEl.textContent = '点击任意处跳过 →';
      clearTimeout(this.watchTimer);
    },
    showTap: function (title, note) {
      this.needsTap = true;
      this.overlay.classList.add('needs-tap');
      this.tapTitleEl.textContent = title || '轻触播放得分动画';
      this.tapNoteEl.textContent = note || '微信 / iOS 无法自动起播时，轻点一下即可播放';
      if (this.skipEl) this.skipEl.textContent = '轻触播放 · 或点右上角 × 跳过';
      clearTimeout(this.watchTimer);
      clearTimeout(this.safetyTimer);
    },
    resumeFromTap: function () {
      if (!this.open) return;
      // 如果是加载错误，先回到首选地址重试；自动起播被拦截则直接在当前视频上重播。
      if (this.video.error) {
        this.fallbackTried = false;
        var src = this.sourceFor(this.key, false) || this.sourceFor(this.key, true);
        this.loadSource(src);
      }
      this.needsTap = false; this.overlay.classList.remove('needs-tap');
      this.attemptToken++;
      var token = this.attemptToken, self = this;
      this.tryPlay(token);
      clearTimeout(this.safetyTimer);
      this.safetyTimer = setTimeout(function () { if (self.open && token === self.attemptToken) self.finish(); }, 18000);
    },
    onVideoError: function () {
      if (!this.open) return;
      if (!this.fallbackTried) {
        var fallback = this.sourceFor(this.key, true);
        if (fallback && fallback !== this.loadedUrl) {
          this.fallbackTried = true;
          this.attemptToken++;
          this.loadSource(fallback);
          this.tryPlay(this.attemptToken);
          return;
        }
      }
      this.showTap('动画加载失败，轻触重试', '请保持网络畅通；也可以点右上角 × 跳过');
    },
    finish: function () {
      if (!this.open) return;
      this.open = false;
      this.attemptToken++;
      this.needsTap = false;
      clearTimeout(this.safetyTimer);
      clearTimeout(this.watchTimer);
      try { this.video.pause(); } catch (err) { /* ignore */ }
      this.overlay.classList.remove('show', 'needs-tap');
      this.overlay.hidden = true;
      try { this.video.currentTime = 0; } catch (err) { /* ignore */ }
      if (this.restoreFocus && this.restoreFocus.focus) { try { this.restoreFocus.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
    },
    skip: function () { this.finish(); },
    closeImmediate: function () { this.finish(); }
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
    // 图鉴只展示真人头像、排名与打法，不显示任何稀有度 / 特效信息。
    grid.innerHTML = list.map(function (p) {
      return '<button type="button" class="roster-card' + (p.id === state.rosterSelectedId ? ' selected' : '') + '" data-id="' + p.id + '" aria-label="' + p.name + '，' + playerGenderLabel(p) + '世界第 ' + p.rank + '">' +
        '<span class="rc-rank">' + pad2(p.rank) + '</span>' +
        '<span class="rc-photo"><img src="' + photoOf(p) + '" alt="' + p.name + '" draggable="false"></span>' +
        '<span class="rc-info"><strong>' + (p.short || p.name) + '</strong><small>' + p.country + ' · ' + p.points + ' PTS</small></span></button>';
    }).join('');
    $$('#rosterTabs button').forEach(function (b) {
      var on = b.dataset.gender === state.rosterGender;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    // 底部选中信息：头像、排名、姓名与打法
    var p = selected;
    var avatar = $('#rdAvatar'); avatar.innerHTML = '<img src="' + photoOf(p) + '" alt="' + p.name + '" draggable="false">';
    var tag = $('#rdRank'); tag.className = 'rank-tag'; tag.textContent = 'NO.' + pad2(p.rank);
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
    if (trigger) Sound.play('click');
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

  // ═════════════════════════ 开局抽卡 ═════════════════════════
  function chooseDrawCards() {
    // 全员等概率：Fisher–Yates 洗牌后取前 3 张，不按排名、等阶或特效权重做任何倾斜。
    return DATA.drawOpponents(DATA.PLAYERS, DATA.DRAW_COUNT, Math.random);
  }
  function frontMarkup(p) {
    var photo = photoOf(p);
    return '<span class="cf-shine"></span>' +
      '<span class="cf-top"><b>#' + pad2(p.rank) + '</b><em>' + p.fx.tier + '</em></span>' +
      (photo ? '<img class="cf-photo" src="' + photo + '" alt="' + p.name + '" draggable="false">' : '') +
      '<span class="cf-bottom"><strong>' + (p.short || p.name) + '</strong><small>' + p.country + ' · ' + p.fx.title + '</small></span>';
  }
  function prepareDraw() {
    state.drawToken++;
    state.drawRevealed = false; state.drawPick = -1;
    state.drawCards = chooseDrawCards();
    var deck = $('#deck'); deck.classList.remove('has-flip');
    $$('.draw-card').forEach(function (card, i) {
      card.classList.remove('is-flipped', 'dimmed'); card.disabled = false;
      var p = state.drawCards[i], fx = p.fx, front = $('.card-front', card);
      front.className = 'card-front cf-card ' + tierClass(fx.tier);
      front.dataset.shape = fx.shape;
      front.style.setProperty('--fx-a', fx.colors[0]); front.style.setProperty('--fx-b', fx.colors[1]);
      front.style.setProperty('--fx-c', fx.colors[2]); front.style.setProperty('--fx-deep', fx.deep);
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
    var fx = p.fx, photo = photoOf(p);
    return '<span class="dr-thumb"><img src="' + photo + '" alt="' + p.name + '" draggable="false"></span>' +
      '<div class="dr-copy"><div class="dr-head">' +
      '<span class="tier-tag ' + tierTagClass(fx.tier) + '">' + fx.tier + '</span>' +
      '<span class="dr-rank">' + playerGenderLabel(p) + '世界第 ' + p.rank + ' · ' + p.points + ' 分</span></div>' +
      '<div class="dr-name-line"><strong>' + p.name + '</strong><span>' + p.en.toUpperCase() + '</span></div>' +
      '<div class="dr-meta"><span class="dot"></span><b>' + p.countryName + ' · ' + p.country + '</b><span class="dot"></span><span>' + p.styleName + '</span><span class="dot"></span><span>实力 ' + p.rating + '</span></div>' +
      '<div class="dr-theme"><i></i>' + fx.title + ' · 专属登场</div></div>';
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
    var fx = p.fx;
    var rb = $('#drawResultBody');
    $('#drawPlaceholder').hidden = true;
    rb.hidden = false; rb.className = 'draw-result';
    rb.style.setProperty('--fx-a', fx.colors[0]); rb.style.setProperty('--fx-b', fx.colors[1]);
    rb.style.setProperty('--fx-c', fx.colors[2]); rb.style.setProperty('--fx-deep', fx.deep);
    rb.innerHTML = resultMarkup(p);
    // 重播进入动画
    rb.style.animation = 'none'; void rb.offsetWidth; rb.style.animation = '';
    var fight = $('#btnFight'); fight.disabled = false;
    setText($('strong', fight), '迎战 ' + (p.short || p.name));
    setText($('small', fight), fx.tier === 'UR' ? '隐藏彩蛋 · 点击上台' : (fx.title + ' · 点击上台'));
    $('#btnRedraw').hidden = false;
    var card = $$('.draw-card')[index];
    var rect = card.getBoundingClientRect();
    // 每个选手都按自己的主题爆发粒子，然后进入专属登场秀。
    FX.playPull(p, rect);
    var token = state.drawToken;
    setTimeout(function () {
      if (token === state.drawToken && state.screen === 'draw') Showcase.show(p);
    }, 380);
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
    if (Showcase.open) Showcase.closeImmediate();
    if (SkillCinema.open) SkillCinema.closeImmediate();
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
        '<div class="how-item"><span class="how-icon orange">键</span><div><strong>键盘也顺手</strong><small>1 快攻 · 2 上旋 · 3 下旋 · 4 左侧旋 · 5 右侧旋 · Q 王之爆冲 · W 将军拔剑 · E 遮挡发球 · P 暂停。</small></div></div>' +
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
    skill: function () {
      return '<p class="how-lead">每场你有三个技能，各自<b>限用一次</b>，不占用球路次数。技能栏位于回球按钮上方，亮起底边表示当前可以使用。</p>' +
        '<div class="how-grid">' +
        '<div class="how-item"><span class="how-icon orange">爆</span><div><strong>王之爆冲 · 相持中可用（Q）</strong><small>75% 概率直接得分；25% 概率球飞出界外、对手得分。每场限 1 次。</small></div></div>' +
        '<div class="how-item"><span class="how-icon pink">剑</span><div><strong>将军拔剑 · 相持中可用（W）</strong><small>55% 概率直接得分；未命中时被对手防回，回合继续。每场限 1 次。</small></div></div>' +
        '<div class="how-item"><span class="how-icon cyan">遮</span><div><strong>遮挡发球 · 仅自己发球时可用（E）</strong><small>60% 概率直接得分；被识破时对手接回发球，回合继续。每场限 1 次。</small></div></div>' +
        '<div class="how-item"><span class="how-icon">禁</span><div><strong>面对王楚钦的特别规则</strong><small>「王之爆冲」和「遮挡发球」会被替换成「班门弄斧」，无任何效果、不消耗次数；「将军拔剑」仍可正常使用。</small></div></div>' +
        '</div>' +
        '<div class="how-callout"><b>使用时机：</b>相持技能要等对手把球打回来（球在你这一边）才能使用；遮挡发球只在自己的发球轮可用。灰色代表当前不可用或已用完。</div>';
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
    if (Showcase.open) Showcase.closeImmediate();
    if (SkillCinema.open) SkillCinema.closeImmediate();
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
    if (SkillCinema.open) SkillCinema.closeImmediate();
    state.pauseOpen = false; state.paused = true; state.match = null; state.matchToken++;
    setScreen('home'); Sound.play('click');
  }
  function describePoint(e, m) {
    var w = e.winner, lh = e.lastHitter, err = m.ball && m.ball.lastError;
    if (e.reason === 'skill_blast') return ['王之爆冲！', '气势如虹，直接得分！'];
    if (e.reason === 'skill_sword') return ['将军拔剑！', '一剑封喉，直接得分！'];
    if (e.reason === 'skill_ace') return ['遮挡发球！', '对手判断失误，直接得分！'];
    if (e.reason === 'skill_blast_out') return ['出界了！', '王之爆冲飞出界外，对手得分。'];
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
    var isSkill = /^skill_/.test(e.reason);
    var d = describePoint(e, m), title = d[0], sub = d[1], tone = e.winner === 'player' ? '' : 'bad';
    if (isSkill) {
      tone = e.reason === 'skill_blast_out' ? 'bad huge' : 'gold huge';
    } else {
      if (e.scores.player === 10 && e.scores.ai === 10) { title = '10 平！'; sub = '每分轮换发球 · 净胜 2 分者胜'; tone = 'gold'; }
      else if (e.gamePoint === 'player') { title = '局点！'; sub = e.winner === 'player' ? '再得 1 分，就能拿下这一局。' : '顶住这一分，把局点握在自己手里。'; tone = 'gold'; }
      else if (e.gamePoint === 'ai') { title = '对手局点'; sub = '这一分必须拿下！'; tone = 'bad'; }
      Sound.play('score', { winner: e.winner });
    }
    showCallout(title, sub, tone, isSkill ? 1250 : 1120);
  }
  function handleSkillEvent(e) {
    if (e.success) {
      if (e.key === 'wang' || e.key === 'jiang') {
        // 命中得分才播动画；动画自带声音，没有内嵌视频时才退回合成音效。
        if (!SkillCinema.play(e.key)) Sound.play(e.key === 'wang' ? 'skillWang' : 'skillSword');
      } else if (e.key === 'hide') Sound.play('skillHide');
      return;
    }
    if (e.key === 'jiang') {
      Sound.play('skillFail');
      showCallout('被防回来了！', '将军拔剑没有直接得分，回合继续。', 'bad', 1080);
    } else if (e.key === 'hide') {
      Sound.play('skillFail');
      showCallout('被识破了！', '遮挡发球没有直接得分，对手接回来了。', 'bad', 1080);
    } else if (e.key === 'wang') {
      Sound.play('skillFail');
    }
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
    FX.confetti(win, m.opponent.fx.tier === 'UR');
    Sound.play(win ? 'win' : 'lose');
    var myToken = state.matchToken;
    setTimeout(function () { if (myToken !== state.matchToken || state.screen !== 'game') return; showMatchResult(e); }, 380);
  }
  function showMatchResult(e) {
    var m = state.match; if (!m) return;
    var win = e.winner === 'player', opp = m.opponent, urWin = win && opp.fx.tier === 'UR';
    var card = $('.mr-card');
    card.className = 'mr-card ' + (win ? (urWin ? 'win ur-win' : 'win') : 'lose');
    setText($('#mrRarity'), opp.fx.tier + ' 对手 · ' + playerGenderLabel(opp) + ' #' + opp.rank);
    setText($('#mrEyebrow'), win ? 'VICTORY · 比赛结束' : 'DEFEAT · 比赛结束');
    setText($('#mrTitle'), urWin ? '你击败了隐藏彩蛋 ' + opp.name : (win ? '胜利' : '惜败'));
    setText($('#mrSub'), win
      ? (urWin ? '连隐藏的 UR 彩蛋也被你亲手拿下！' : '漂亮！抓住机会拿下赛点。')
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
      else if (e.type === 'skill') { handleSkillEvent(e); }
      else if (e.type === 'point') { handlePointEvent(e); }
      else if (e.type === 'matchOver') { handleMatchOver(e); }
      else if (e.type === 'bufferExpired') { /* 预点过期，不打扰玩家 */ }
    }
  }
  function pressShot(type) {
    var m = state.match; if (!m || state.screen !== 'game' || state.paused || state.matchOverShown || SkillCinema.open) return;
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
  function pressSkill(key) {
    var m = state.match; if (!m || state.screen !== 'game' || state.paused || state.matchOverShown || SkillCinema.open) return;
    Sound.ensure();
    var res = m.useSkill(key);
    if (!res.ok) return;
    // 在本次手势内同步处理技能事件：命中时可立即起播动画（并保留用户手势带来的音频许可）。
    handleEngineEvents(m.drainEvents());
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

    // 技能栏：每场各一次；面对王楚钦时“王之爆冲 / 遮挡发球”变成无效果的“班门弄斧”。
    var oppWang = m.opponent && m.opponent.id === 'wangcq';
    $$('.skill-btn').forEach(function (btn) {
      var key = btn.dataset.skill, cfg = E.SKILLS[key];
      if (!cfg) return;
      var icon = $('.skill-icon', btn), strong = $('.skill-copy strong', btn), small = $('.skill-copy small', btn), count = $('.skill-count', btn);
      var blocked = oppWang && cfg.blockVsWang;
      var used = !!(m.skills[key] && m.skills[key].used);
      var usable = m.canUseSkill(key);
      if (blocked) {
        setText(icon, '斧'); setText(strong, '班门弄斧'); setText(small, '无任何效果');
        count.hidden = true; btn.disabled = true;
        btn.classList.add('is-blocked'); btn.classList.remove('is-ready', 'is-used');
        btn.setAttribute('aria-label', '班门弄斧，面对王楚钦时无任何效果');
      } else {
        count.hidden = false;
        setText(icon, key === 'wang' ? '爆' : key === 'jiang' ? '剑' : '遮');
        setText(strong, cfg.name);
        setText(small, used ? '已使用' : (Math.round(cfg.chance * 100) + '% 直接得分'));
        setText(count, used ? '0' : '1');
        btn.disabled = !usable;
        btn.classList.remove('is-blocked');
        btn.classList.toggle('is-used', used);
        btn.classList.toggle('is-ready', usable);
        btn.setAttribute('aria-label', cfg.name + '，' + (used ? '已使用' : (Math.round(cfg.chance * 100) + '% 直接得分')) + '，每场限用一次');
      }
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
    $('#btnMystery').addEventListener('click', function () { Sound.play('click'); setScreen('draw'); });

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
    $$('.skill-btn').forEach(function (btn) {
      // 用 click（而不是 pointerdown）：触屏 tap 的 click 在手指抬起后才触发，
      // 技能动画遮罩不会被同一手势的后续 click 穿透而瞬间关闭。
      btn.addEventListener('click', function (e) {
        if (btn.disabled) return;
        e.preventDefault(); pressSkill(btn.dataset.skill);
      });
    });
    bindGameControls();

    // 专属登场秀点击 / Escape
    $('#pullShowcase').addEventListener('click', function () { if (Showcase.open) Showcase.hide(); });
    document.addEventListener('keydown', function (e) {
      if (SkillCinema.open) {
        if (e.key === 'Escape') { e.preventDefault(); SkillCinema.skip(); }
        else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (SkillCinema.needsTap) SkillCinema.resumeFromTap(); else SkillCinema.skip();
        }
        return;
      }
      if (Showcase.open) {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); Showcase.hide(); }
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
      var skillMap = { q: 'wang', w: 'jiang', e: 'hide' };
      var skillKey = skillMap[String(e.key).toLowerCase()];
      if (skillKey) { e.preventDefault(); pressSkill(skillKey); return; }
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
    FX.resize(); Showcase.resize();
    if (gameRenderer) { syncGameLayout(); }
  }

  // ═════════════════════════ 主循环 ═════════════════════════
  var lastTime = 0, acc = 0, engineStep = 1 / 120;
  function frame(now) {
    var dt = lastTime ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 0.016;
    lastTime = now;
    FX.update(dt);
    Showcase.update(dt);
    if (state.screen === 'home') {
      R.drawHero($('#heroCanvas'), now / 1000, DATA.BY_ID.wangcq);
    } else if (state.screen === 'game' && state.match) {
      var m = state.match;
      if (!state.paused && !SkillCinema.open) {
        acc += dt;
        var steps = 0;
        while (acc >= engineStep && steps < 8 && !state.paused && !SkillCinema.open) {
          acc -= engineStep; steps++;
          m.update(engineStep);
          handleEngineEvents(m.drainEvents());
        }
        if (steps >= 8) acc = 0;
      }
      if (!gameRenderer) gameRenderer = new R.GameRenderer($('#gameCanvas'));
      gameRenderer.draw(m, (state.paused || SkillCinema.open) ? 0 : dt);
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
    FX.init(); Showcase.init(); SkillCinema.init();
    // 准备首屏
    renderRoster();
    bindEvents();
    onResize();
    lastTime = 0;
    requestAnimationFrame(frame);
  }

  // 暴露少量调试 / 自动化测试入口（不影响正常玩法）
  window.__spin11 = {
    state: state, DATA: DATA, Engine: E, Sound: Sound, FX: FX, Showcase: Showcase, SkillCinema: SkillCinema,
    startMatch: startMatch, setScreen: setScreen, prepareDraw: prepareDraw, flipCard: flipCard,
    selectRosterPlayer: selectRosterPlayer, openRoster: openRoster, openPause: openPause, resumeGame: resumeGame,
    pressShot: pressShot, pressSkill: pressSkill, getRenderer: function () { return gameRenderer; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
