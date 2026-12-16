/* SPIN 11 · 球星与排名数据
 * 排名口径：WTT 世界乒联 2026 第 51 周（2026-12-14 更新）
 * 玩法数值（rating / style）为本作原创，不代表官方技术统计。
 */
(function (root) {
  'use strict';

  const PLAYERS = [
    // ───────────── 男单 TOP 10 ─────────────
    {
      id: 'sora', name: '松岛辉空', short: '松岛辉空', en: 'Sora Matsushima', mark: '松',
      country: 'JPN', countryName: '日本', gender: 'M', rank: 1, points: 7680,
      rating: 92, style: 'spin', styleName: '左手 · 旋转掌控',
      kit: '#2058cf', kit2: '#f4f6ff', number: '01', skin: '#efc5a3', hair: '#121722',
      signature: '左手持拍，节奏轻盈，旋转变化细腻。'
    },
    {
      id: 'wangcq', name: '王楚钦', short: '王楚钦', en: 'Wang Chuqin', mark: '钦',
      country: 'CHN', countryName: '中国', gender: 'M', rank: 2, points: 6738,
      rating: 97, style: 'attack', styleName: '左手 · 强势进攻',
      kit: '#d92836', kit2: '#ffd35c', number: '02', skin: '#f0c7a5', hair: '#11141b',
      signature: '左手重炮，发球抢攻犀利，正手连续压迫感十足。'
    },
    {
      id: 'felix', name: '费利克斯·勒布伦', short: 'F·勒布伦', en: 'Felix Lebrun', mark: '勒',
      country: 'FRA', countryName: '法国', gender: 'M', rank: 3, points: 6559,
      rating: 93, style: 'attack', styleName: '直板 · 极速衔接',
      kit: '#1d4ed8', kit2: '#f8fafc', number: '03', skin: '#f2c7a5', hair: '#c99154',
      signature: '直板横打，近台衔接快如闪电，落点刁钻。'
    },
    {
      id: 'harimoto', name: '张本智和', short: '张本智和', en: 'Tomokazu Harimoto', mark: '本',
      country: 'JPN', countryName: '日本', gender: 'M', rank: 4, points: 5913,
      rating: 91, style: 'attack', styleName: '反手 · 近台快攻',
      kit: '#1649bd', kit2: '#ffffff', number: '04', skin: '#f0c4a0', hair: '#11141b',
      signature: '反手拧拉强势，近台提速，气势逼人。'
    },
    {
      id: 'hugo', name: '雨果·卡尔德拉诺', short: '雨果', en: 'Hugo Calderano', mark: '雨',
      country: 'BRA', countryName: '巴西', gender: 'M', rank: 5, points: 5910,
      rating: 91, style: 'allround', styleName: '力量 · 中远台对拉',
      kit: '#0c9663', kit2: '#ffe04a', number: '05', skin: '#d9a178', hair: '#1a1c23',
      signature: '身体素质出众，中远台对拉势大力沉。'
    },
    {
      id: 'lin', name: '林昀儒', short: '林昀儒', en: 'Lin Yun-Ju', mark: '林',
      country: 'TPE', countryName: '中国台北', gender: 'M', rank: 6, points: 5780,
      rating: 90, style: 'control', styleName: '左手 · 冷静控制',
      kit: '#176bcb', kit2: '#e8f4ff', number: '06', skin: '#f0c7a5', hair: '#121722',
      signature: '左手持拍，反手拧拉安静而致命，节奏沉稳。'
    },
    {
      id: 'moregard', name: '特鲁斯·莫雷加德', short: '莫雷加德', en: 'Truls Moregard', mark: '莫',
      country: 'SWE', countryName: '瑞典', gender: 'M', rank: 7, points: 5260,
      rating: 89, style: 'spin', styleName: '灵感 · 旋转变化',
      kit: '#f0b92e', kit2: '#1d4ed8', number: '07', skin: '#f1c9a9', hair: '#d3a15f',
      signature: '六边形战士，手感天马行空，旋转充满想象力。'
    },
    {
      id: 'jang', name: '张禹珍', short: '张禹珍', en: 'Jang Woojin', mark: '禹',
      country: 'KOR', countryName: '韩国', gender: 'M', rank: 8, points: 4258,
      rating: 87, style: 'attack', styleName: '正手 · 强力弧圈',
      kit: '#d93d4c', kit2: '#ffffff', number: '08', skin: '#efc7a8', hair: '#12151c',
      signature: '正手弧圈质量十足，敢打敢拼的进攻型选手。'
    },
    {
      id: 'togeshi', name: '户上隼辅', short: '户上隼辅', en: 'Shunsuke Togami', mark: '户',
      country: 'JPN', countryName: '日本', gender: 'M', rank: 9, points: 4148,
      rating: 86, style: 'attack', styleName: '速度 · 近台突击',
      kit: '#1653c4', kit2: '#ffe36e', number: '09', skin: '#f0c6a2', hair: '#11141b',
      signature: '近台两面快速突击，衔接紧凑，冲击力强。'
    },
    {
      id: 'alexis', name: '艾利克斯·勒布伦', short: 'A·勒布伦', en: 'Alexis Lebrun', mark: '艾',
      country: 'FRA', countryName: '法国', gender: 'M', rank: 10, points: 3630,
      rating: 85, style: 'allround', styleName: '均衡 · 快速相持',
      kit: '#1c4fd0', kit2: '#ffffff', number: '10', skin: '#f2c8a8', hair: '#b77b4a',
      signature: '勒布伦兄弟中的哥哥，两面均衡，相持韧劲十足。'
    },

    // ───────────── 女单 TOP 10 ─────────────
    {
      id: 'sys', name: '孙颖莎', short: '孙颖莎', en: 'Sun Yingsha', mark: '莎',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 1, points: 9761,
      rating: 96, style: 'attack', styleName: '暴力正手 · 全面压制',
      kit: '#d92836', kit2: '#ffd35c', number: '01', skin: '#f3cfad', hair: '#15151c',
      signature: '正手爆冲势不可挡，攻防转换行云流水。'
    },
    {
      id: 'wmy', name: '王曼昱', short: '王曼昱', en: 'Wang Manyu', mark: '昱',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 2, points: 7807,
      rating: 93, style: 'allround', styleName: '反手体系 · 中台相持',
      kit: '#d92836', kit2: '#ffd35c', number: '02', skin: '#f2caa8', hair: '#17171d',
      signature: '反手体系厚实，中远台相持能力出色。'
    },
    {
      id: 'miwa', name: '张本美和', short: '张本美和', en: 'Miwa Harimoto', mark: '和',
      country: 'JPN', countryName: '日本', gender: 'F', rank: 3, points: 6989,
      rating: 91, style: 'attack', styleName: '速度 · 两面快攻',
      kit: '#e6b63a', kit2: '#1d4ed8', number: '03', skin: '#f3cfad', hair: '#15151c',
      signature: '年仅十八岁已跻身世界前三，两面速度惊人。'
    },
    {
      id: 'wangyd', name: '王艺迪', short: '王艺迪', en: 'Wang Yidi', mark: '迪',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 4, points: 5880,
      rating: 90, style: 'attack', styleName: '力量 · 重炮正手',
      kit: '#d92836', kit2: '#ffd35c', number: '04', skin: '#f2caa8', hair: '#18151b',
      signature: '正手力量十足，站定之后的重炮极具威胁。'
    },
    {
      id: 'kuaiman', name: '蒯曼', short: '蒯曼', en: 'Kuai Man', mark: '蒯',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 5, points: 5660,
      rating: 89, style: 'control', styleName: '左手 · 落点控制',
      kit: '#d92836', kit2: '#ffe171', number: '05', skin: '#f3cfad', hair: '#15151c',
      signature: '左手持拍，落点意识出色，节奏变化丰富。'
    },
    {
      id: 'hayata', name: '早田希娜', short: '早田希娜', en: 'Hina Hayata', mark: '早',
      country: 'JPN', countryName: '日本', gender: 'F', rank: 6, points: 4840,
      rating: 87, style: 'attack', styleName: '左手 · 高抛发球',
      kit: '#e9b63b', kit2: '#224dc2', number: '06', skin: '#f4d1b2', hair: '#5a3524',
      signature: '左手高抛发球变化多端，相持中敢于变线。'
    },
    {
      id: 'chenxt', name: '陈幸同', short: '陈幸同', en: 'Chen Xingtong', mark: '同',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 7, points: 4660,
      rating: 86, style: 'control', styleName: '稳健 · 防守反击',
      kit: '#d92836', kit2: '#ffd35c', number: '07', skin: '#f2caa8', hair: '#18151b',
      signature: '沉稳耐心，防守转攻的衔接流畅自然。'
    },
    {
      id: 'chenyi', name: '陈熠', short: '陈熠', en: 'Chen Yi', mark: '熠',
      country: 'CHN', countryName: '中国', gender: 'F', rank: 8, points: 4260,
      rating: 85, style: 'allround', styleName: '臂展 · 两面弧圈',
      kit: '#d92836', kit2: '#ffda6a', number: '08', skin: '#f3cfad', hair: '#15151c',
      signature: '身材高挑、护台面积大，两面弧圈稳健。'
    },
    {
      id: 'sato', name: '佐藤瞳', short: '佐藤瞳', en: 'Hitomi Sato', mark: '瞳',
      country: 'JPN', countryName: '日本', gender: 'F', rank: 9, points: 4220,
      rating: 84, style: 'chop', styleName: '削球 · 旋转防守',
      kit: '#df493c', kit2: '#ffffff', number: '09', skin: '#f2caa8', hair: '#2b1b19',
      signature: '典型削球打法，旋转深浅变化让进攻者极为头疼。'
    },
    {
      id: 'otomo', name: '大藤沙月', short: '大藤沙月', en: 'Satsuki Odo', mark: '月',
      country: 'JPN', countryName: '日本', gender: 'F', rank: 10, points: 3710,
      rating: 84, style: 'attack', styleName: '反手 · 快速弹击',
      kit: '#1e56c9', kit2: '#ffffff', number: '10', skin: '#f3cfad', hair: '#261c1c',
      signature: '反手弹击速度快、突然性强，近台压迫感十足。'
    }
  ];

  // ───────────── 专属抽卡登场特效 ─────────────
  // power 10→1 对应单打世界排名 1→10；抽中后的粒子数量、光环、时长、音效层次都由 power 决定。
  // 唯一的隐藏彩蛋例外：power 12 / UR，拥有最华丽的金焰龙纹登场秀。
  const FX_THEMES = {
    sora:     { power: 10, title: '流星逐月', sigil: '星', shape: 'star',      pattern: 'starfield', colors: ['#e7f8ff', '#55d7ff', '#3f7dff'], deep: '#06162b', rays: true,  notes: [293.66, 369.99, 440.00, 554.37, 659.25, 880.00], wave: 'triangle', tempo: 0.070 },
    wangcq:   { power: 12, title: '龙焰焚天', sigil: '龙', shape: 'flame',     pattern: 'ember',     colors: ['#fff1c2', '#ffc44d', '#ff7a36'], deep: '#1a0d04', rays: true,  notes: [196.00, 261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50], wave: 'triangle', tempo: 0.075, special: true },
    felix:    { power: 8,  title: '电光石火', sigil: '电', shape: 'bolt',      pattern: 'speed',     colors: ['#f2eaff', '#8e8cff', '#3fd9ff'], deep: '#100c2d', rays: true,  notes: [329.63, 440.00, 554.37, 659.25, 880.00, 1108.73], wave: 'square',   tempo: 0.065 },
    harimoto: { power: 7,  title: '烈炎雷鸣', sigil: '雷', shape: 'spark',     pattern: 'stained',   colors: ['#fff0c2', '#ff9746', '#ff4848'], deep: '#260a0a', rays: false, notes: [220.00, 277.18, 329.63, 440.00, 554.37, 659.25], wave: 'triangle', tempo: 0.065 },
    hugo:     { power: 6,  title: '森罗万象', sigil: '森', shape: 'leaf',      pattern: 'aurora',    colors: ['#f3ffd9', '#9bea62', '#19b77a'], deep: '#061e15', rays: false, notes: [246.94, 329.63, 392.00, 493.88, 587.33, 783.99], wave: 'triangle', tempo: 0.080 },
    lin:      { power: 5,  title: '静水流深', sigil: '澜', shape: 'bubble',    pattern: 'ripple',    colors: ['#e3fbff', '#4cc9f0', '#3d6be0'], deep: '#061728', rays: false, notes: [246.94, 311.13, 369.99, 493.88, 622.25], wave: 'sine',     tempo: 0.090 },
    moregard: { power: 4,  title: '六边星域', sigil: '六', shape: 'hex',       pattern: 'stained',   colors: ['#fff2b8', '#ffd45e', '#ad7bff'], deep: '#180f2d', rays: false, notes: [311.13, 392.00, 466.16, 622.25, 739.99], wave: 'triangle', tempo: 0.080 },
    jang:     { power: 3,  title: '熔岩裂地', sigil: '岩', shape: 'shard',     pattern: 'halftone',  colors: ['#fff0cf', '#ff8755', '#d63a3a'], deep: '#280a08', rays: false, notes: [196.00, 246.94, 293.66, 392.00, 493.88], wave: 'triangle', tempo: 0.085 },
    togeshi:  { power: 2,  title: '天雷疾驰', sigil: '驰', shape: 'tri',       pattern: 'speed',     colors: ['#e5f6ff', '#5cc8ff', '#3f7dff'], deep: '#07182e', rays: false, notes: [329.63, 415.30, 493.88, 659.25], wave: 'square',   tempo: 0.070 },
    alexis:   { power: 1,  title: '蔚蓝潮汐', sigil: '潮', shape: 'dot',       pattern: 'waves',     colors: ['#e6f6ff', '#4ebce8', '#345bd1'], deep: '#071728', rays: false, notes: [261.63, 329.63, 392.00, 523.25], wave: 'sine',     tempo: 0.095 },
    sys:      { power: 10, title: '烈日当空', sigil: '阳', shape: 'diamond',   pattern: 'sunburst',  colors: ['#fff3c9', '#ffd24a', '#ff5c4d'], deep: '#2b0c08', rays: true,  notes: [293.66, 392.00, 493.88, 587.33, 783.99, 987.77], wave: 'triangle', tempo: 0.070 },
    wmy:      { power: 9,  title: '霜月曼舞', sigil: '霜', shape: 'crystal',   pattern: 'starfield', colors: ['#ebfbff', '#8bdcff', '#798dff'], deep: '#09142e', rays: true,  notes: [277.18, 369.99, 440.00, 554.37, 739.99, 880.00], wave: 'sine',     tempo: 0.072 },
    miwa:     { power: 8,  title: '千樱乱舞', sigil: '樱', shape: 'petal',     pattern: 'aurora',    colors: ['#ffeaf4', '#ff9ccb', '#ff6a8e'], deep: '#2a0c1c', rays: true,  notes: [329.63, 415.30, 493.88, 659.25, 830.61, 987.77], wave: 'triangle', tempo: 0.073 },
    wangyd:   { power: 7,  title: '炽焰重炮', sigil: '焰', shape: 'heart',     pattern: 'halftone',  colors: ['#fff0d2', '#ffb257', '#ff633e'], deep: '#280f07', rays: false, notes: [261.63, 329.63, 392.00, 523.25, 659.25], wave: 'triangle', tempo: 0.075 },
    kuaiman:  { power: 6,  title: '涟漪幻境', sigil: '涟', shape: 'ring',      pattern: 'waves',     colors: ['#ecfbff', '#7bdcff', '#7c8cff'], deep: '#091631', rays: false, notes: [293.66, 369.99, 440.00, 587.33, 739.99], wave: 'sine',     tempo: 0.082 },
    hayata:   { power: 5,  title: '蝶舞花火', sigil: '蝶', shape: 'butterfly', pattern: 'aurora',    colors: ['#ffe7f3', '#ff8bc9', '#ffbe6b'], deep: '#290e22', rays: false, notes: [293.66, 369.99, 440.00, 554.37, 698.46], wave: 'triangle', tempo: 0.085 },
    chenxt:   { power: 4,  title: '镜花水月', sigil: '镜', shape: 'feather',   pattern: 'halftone',  colors: ['#effcff', '#b5e6f4', '#8ea9ff'], deep: '#0a1728', rays: false, notes: [246.94, 329.63, 415.30, 523.25, 659.25], wave: 'sine',     tempo: 0.090 },
    chenyi:   { power: 3,  title: '虹光流云', sigil: '虹', shape: 'cross',     pattern: 'starfield', colors: ['#f6efff', '#c29cff', '#61e6dd'], deep: '#11112b', rays: false, notes: [277.18, 369.99, 440.00, 554.37, 739.99], wave: 'triangle', tempo: 0.085 },
    sato:     { power: 2,  title: '雪舞冰晶', sigil: '雪', shape: 'snow',      pattern: 'ripple',    colors: ['#f6fdff', '#b7e6fb', '#7aa8e8'], deep: '#0a1a2b', rays: false, notes: [293.66, 349.23, 440.00, 587.33], wave: 'sine',     tempo: 0.100 },
    otomo:    { power: 1,  title: '月影绯樱', sigil: '月', shape: 'note',      pattern: 'waves',     colors: ['#ffe9f0', '#ff8daf', '#d75c9d'], deep: '#270b1b', rays: false, notes: [246.94, 311.13, 369.99, 493.88], wave: 'triangle', tempo: 0.100 }
  };

  function tierFor(id, power) {
    if (id === 'wangcq') return 'UR';
    if (power >= 9) return 'SSR+';
    if (power >= 7) return 'SSR';
    if (power >= 4) return 'SR+';
    return 'SR';
  }

  PLAYERS.forEach(function (p) {
    var fx = FX_THEMES[p.id];
    if (!fx) throw new Error('Missing FX theme for ' + p.id);
    fx.tier = tierFor(p.id, fx.power);
    fx.seconds = p.id === 'wangcq' ? 4300 : 1850 + fx.power * 160;
    p.fx = fx;
  });

  const BY_ID = Object.create(null);
  PLAYERS.forEach(function (p) { BY_ID[p.id] = p; });

  const DIFFICULTY = [
    { id: 0, name: '休闲', en: 'CASUAL', desc: '对手失误更多，适合轻松上手。' },
    { id: 1, name: '标准', en: 'PRO', desc: '接近真实对抗，推荐第一次游玩。' },
    { id: 2, name: '传奇', en: 'LEGEND', desc: '世界前十火力全开，每一分都要算。' }
  ];

  // 等概率抽卡：对全部 20 位选手做 Fisher–Yates 洗牌，不放回取前 count 张。
  // 每个卡位抽到任意一位选手的概率都是 1/20；抽卡特效的华丽度不参与概率计算。
  function drawOpponents(players, count, rng) {
    var pool = players.slice();
    var rand = rng || Math.random;
    var n = Math.min(count, pool.length);
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, n);
  }

  const DATA = {
    PLAYERS: PLAYERS,
    BY_ID: BY_ID,
    DIFFICULTY: DIFFICULTY,
    RANK_SNAPSHOT: '2026 第 51 周',
    RANK_DATE: '2026-12-14',
    DRAW_COUNT: 3,
    drawOpponents: drawOpponents
  };

  root.TTData = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
