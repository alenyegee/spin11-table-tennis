/* SPIN 11 · Canvas 场景渲染：标准球台、球网、人物、球路与主场氛围 */
(function (root) {
  'use strict';
  const K = root.TTEngine.K;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const FLOOR = K.FLOOR;

  // ───────────── 3D → 2D 投影 ─────────────
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function normalize(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  function createProjector(w, h, opt) {
    opt = opt || {};
    const cam = opt.cam || [0, -4.2, 2.2];
    const target = opt.target || [0, 0.15, 0.12];
    const f = normalize(sub(target, cam));
    const r = normalize(cross(f, [0, 0, 1]));
    const u = cross(r, f);
    const focal = opt.focal || Math.min(w * 1.68, h * 1.24);
    const cx = opt.cx == null ? w / 2 : opt.cx;
    const cy = opt.cy == null ? h * 0.58 : opt.cy;
    return function project(x, y, z) {
      const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
      const depth = dx * f[0] + dy * f[1] + dz * f[2];
      const inv = focal / Math.max(0.12, depth);
      return {
        x: cx + (dx * r[0] + dy * r[1] + dz * r[2]) * inv,
        y: cy - (dx * u[0] + dy * u[1] + dz * u[2]) * inv,
        s: inv
      };
    };
  }

  function rgba(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return 'rgba(255,255,255,' + a + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function shade(hex, f) {
    const n = parseInt(hex.replace('#', ''), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = clamp(Math.round(r * f), 0, 255); g = clamp(Math.round(g * f), 0, 255); b = clamp(Math.round(b * f), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // 固定种子光斑，避免每帧随机闪烁
  const BOKEH = [];
  for (let i = 0; i < 34; i++) {
    const a = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    const b = Math.abs(Math.sin(i * 78.233 + 1.7) * 12543.853) % 1;
    const c = Math.abs(Math.sin(i * 33.71 + 9.2) * 9123.77) % 1;
    BOKEH.push({ x: a, y: b, r: 1.1 + c * 3.8, col: c > 0.55 ? '#62e4ff' : (c > 0.3 ? '#ffd97a' : '#ffffff'), a: 0.07 + c * 0.18, ph: i * 1.37 });
  }

  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function line(ctx, a, b, stroke, lw) {
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke();
  }

  // ───────────── 背景与地板 ─────────────
  function drawArena(ctx, W, H, P, time, opt) {
    opt = opt || {};
    const topGlow = opt.glowY == null ? H * 0.22 : opt.glowY;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#04101a');
    bg.addColorStop(0.42, '#071a29');
    bg.addColorStop(1, '#05121d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // 场馆顶灯与品牌色氛围
    let g = ctx.createRadialGradient(W * 0.50, topGlow, 0, W * 0.50, topGlow, W * 0.78);
    g.addColorStop(0, 'rgba(48,154,200,0.28)');
    g.addColorStop(0.45, 'rgba(25,92,132,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W * 0.94, topGlow * 0.62, 0, W * 0.94, topGlow * 0.62, W * 0.36);
    g.addColorStop(0, 'rgba(216,255,79,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W * 0.05, H * 0.52, 0, W * 0.05, H * 0.52, W * 0.42);
    g.addColorStop(0, 'rgba(255,117,50,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 远处观众席灯点
    for (const b of BOKEH) {
      const x = b.x * W;
      const y = H * 0.05 + b.y * Math.max(70, H * 0.24);
      const blink = 0.72 + 0.28 * Math.sin(time * 0.9 + b.ph);
      ctx.beginPath();
      ctx.arc(x, y, b.r * (0.85 + 0.15 * blink), 0, Math.PI * 2);
      ctx.fillStyle = rgba(b.col, b.a * blink);
      ctx.fill();
    }

    // 球馆后墙 LED 灯带
    if (!opt.hero) {
      const bandY = H * 0.185;
      const lg = ctx.createLinearGradient(0, bandY, W, bandY);
      lg.addColorStop(0, 'rgba(52,191,255,0)');
      lg.addColorStop(0.2, 'rgba(52,191,255,0.23)');
      lg.addColorStop(0.5, 'rgba(216,255,79,0.3)');
      lg.addColorStop(0.8, 'rgba(52,191,255,0.23)');
      lg.addColorStop(1, 'rgba(52,191,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(W * 0.06, bandY, W * 0.88, 2);
      ctx.fillStyle = 'rgba(104,211,255,0.30)';
      ctx.font = '700 ' + Math.max(8, W * 0.019) + 'px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('S P I N   ·   1 1   ·   W T T   T O P   1 0', W / 2, bandY - 8);
    }

    // 透视地板网格
    ctx.save();
    ctx.lineCap = 'round';
    const yMin = -4.6, yMax = 5.2;
    for (let xi = -6; xi <= 6; xi++) {
      const xw = xi * 0.72;
      const a = P(xw, yMin, FLOOR);
      const b = P(xw, yMax, FLOOR);
      ctx.strokeStyle = 'rgba(95,196,230,0.065)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let yi = -4.4; yi <= 5.0; yi += 0.72) {
      const a = P(-5.2, yi, FLOOR);
      const b = P(5.2, yi, FLOOR);
      ctx.strokeStyle = 'rgba(95,196,230,0.055)';
      ctx.lineWidth = yi < 0.2 ? 1.2 : 0.8;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();

    // 球台下方的聚光
    const c = P(0, 0.1, FLOOR);
    const scale = P(0, -1.2, FLOOR).s;
    const sg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, Math.max(W * 0.5, scale * 2.0));
    sg.addColorStop(0, 'rgba(24,131,177,0.25)');
    sg.addColorStop(0.55, 'rgba(12,72,105,0.12)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(c.x, c.y); ctx.scale(1, 0.27);
    ctx.beginPath(); ctx.arc(0, 0, Math.max(W * 0.5, scale * 2.0), 0, Math.PI * 2);
    ctx.fillStyle = sg; ctx.fill();
    ctx.restore();
  }

  // ───────────── 球台（标准 2.74 × 1.525 m；台面高 0.76 m） ─────────────
  function drawTable(ctx, P, time, opt) {
    opt = opt || {};
    const HW = K.HW, HL = K.HL;
    const nL = P(-HW, -HL, 0), nR = P(HW, -HL, 0), fR = P(HW, HL, 0), fL = P(-HW, HL, 0);

    // 台下阴影
    const sc = P(0, 0.1, FLOOR + 0.002);
    const sw = Math.max(40, P(-HW, -HL, FLOOR).s * 2.1);
    ctx.save();
    ctx.translate(sc.x, sc.y); ctx.scale(1, 0.26);
    const sg = ctx.createRadialGradient(0, 0, sw * 0.15, 0, 0, sw);
    sg.addColorStop(0, 'rgba(0,0,0,0.60)'); sg.addColorStop(0.6, 'rgba(0,0,0,0.28)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, sw, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 桌腿与横梁
    const legTop = -0.055, legBottom = FLOOR + 0.035;
    const legPositions = [[-0.61, -1.12], [0.61, -1.12], [-0.61, 1.12], [0.61, 1.12]];
    for (const [lx, ly] of legPositions) {
      const lt = P(lx, ly, legTop), lb = P(lx, ly, legBottom);
      const lw = Math.max(3, lt.s * 0.052);
      const lg = ctx.createLinearGradient(lt.x - lw, 0, lt.x + lw, 0);
      lg.addColorStop(0, '#09141f'); lg.addColorStop(0.45, '#284251'); lg.addColorStop(1, '#07101a');
      ctx.strokeStyle = lg; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lt.x, lt.y); ctx.lineTo(lb.x, lb.y); ctx.stroke();
    }
    // 近端横梁
    const barL = P(-0.61, -1.12, -0.57), barR = P(0.61, -1.12, -0.57);
    ctx.strokeStyle = '#1e3645'; ctx.lineWidth = Math.max(2, barL.s * 0.03); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(barL.x, barL.y); ctx.lineTo(barR.x, barR.y); ctx.stroke();

    // 近侧桌板厚边
    const drop = 0.055;
    const apron = [nL, nR, P(HW, -HL, -drop), P(-HW, -HL, -drop)];
    const ag = ctx.createLinearGradient(0, nL.y, 0, nL.y + Math.max(10, nL.s * 0.06));
    ag.addColorStop(0, '#08283e'); ag.addColorStop(1, '#04131f');
    poly(ctx, apron, ag);

    // 台面
    const g = ctx.createLinearGradient(0, fL.y, 0, nL.y);
    g.addColorStop(0, '#0f4c70');
    g.addColorStop(0.45, '#0d5b86');
    g.addColorStop(1, '#0b4a70');
    poly(ctx, [nL, nR, fR, fL], g);
    // 台面高光
    ctx.save();
    ctx.beginPath(); ctx.moveTo(nL.x, nL.y); ctx.lineTo(nR.x, nR.y); ctx.lineTo(fR.x, fR.y); ctx.lineTo(fL.x, fL.y); ctx.closePath();
    ctx.clip();
    const sheen = ctx.createLinearGradient(fL.x, fL.y, nR.x, nR.y);
    sheen.addColorStop(0, 'rgba(255,255,255,0.00)');
    sheen.addColorStop(0.42, 'rgba(179,235,255,0.075)');
    sheen.addColorStop(0.55, 'rgba(179,235,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, nR.x + 10, nL.y + 10);
    ctx.restore();

    // 边线、端线、中线（2cm 白线，按透视缩放）
    const inset = 0.022;
    const lwAt = (p) => Math.max(1.3, p.s * 0.02);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(225,249,255,0.45)'; ctx.shadowBlur = 5;
    const L1 = { x: -HW + inset, y: -HL + inset }, L2 = { x: -HW + inset, y: HL - inset };
    const R1 = { x: HW - inset, y: -HL + inset }, R2 = { x: HW - inset, y: HL - inset };
    let a = P(L1.x, L1.y, 0.002), b = P(L2.x, L2.y, 0.002);
    line(ctx, a, b, 'rgba(243,251,255,0.94)', lwAt(a));
    a = P(R1.x, R1.y, 0.002); b = P(R2.x, R2.y, 0.002);
    line(ctx, a, b, 'rgba(243,251,255,0.94)', lwAt(a));
    a = P(L1.x, L1.y, 0.002); b = P(R1.x, R1.y, 0.002);
    line(ctx, a, b, 'rgba(243,251,255,0.94)', lwAt(a));
    a = P(L2.x, L2.y, 0.002); b = P(R2.x, R2.y, 0.002);
    line(ctx, a, b, 'rgba(243,251,255,0.94)', lwAt(a));
    a = P(0, -HL + inset, 0.002); b = P(0, HL - inset, 0.002);
    line(ctx, a, b, 'rgba(243,251,255,0.86)', Math.max(1.1, lwAt(a) * 0.55));
    ctx.restore();

    // 台面细微品牌字样（不影响“标准”比例）
    const brand = P(0, -0.92, 0.002);
    ctx.save();
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = '#dff7ff';
    ctx.font = '800 ' + Math.max(8, brand.s * 0.085) + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S P I N   1 1', brand.x, brand.y);
    ctx.restore();
  }

  // ───────────── 球网（高 15.25cm，左右各出界 15.25cm） ─────────────
  function drawNet(ctx, P, time) {
    const half = K.NET_HALF, NH = K.NET_H;
    const bl = P(-half, 0, 0), br = P(half, 0, 0), tl = P(-half, 0, NH), tr = P(half, 0, NH);
    // 网面底色
    poly(ctx, [bl, br, tr, tl], 'rgba(3,10,18,0.46)');
    ctx.save();
    ctx.strokeStyle = 'rgba(188,220,235,0.27)';
    ctx.lineWidth = 1;
    const columns = 34;
    for (let i = 0; i <= columns; i++) {
      const x = -half + (i / columns) * half * 2;
      const a = P(x, 0, 0.004), b = P(x, 0, NH);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let j = 1; j <= 4; j++) {
      const z = (j / 5) * NH;
      const a = P(-half, 0, z), b = P(half, 0, z);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
    // 白色网带
    const bandLow = NH - 0.014;
    const q = [P(-half, 0, bandLow), P(half, 0, bandLow), tr, tl];
    ctx.save(); ctx.shadowColor = 'rgba(220,247,255,0.45)'; ctx.shadowBlur = 5;
    poly(ctx, q, '#f3fbff');
    ctx.restore();
    // 网柱
    for (const side of [-1, 1]) {
      const x = side * half;
      const bot = P(x, 0, 0), top = P(x, 0, NH + 0.016);
      ctx.strokeStyle = 'rgba(2,8,14,0.85)'; ctx.lineWidth = Math.max(4, bot.s * 0.027); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bot.x, bot.y + 1); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.strokeStyle = '#c9d7df'; ctx.lineWidth = Math.max(2, bot.s * 0.015);
      ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
  }

  // ───────────── 人物 ─────────────
  function drawCharacter(ctx, P, c) {
    const feet = P(c.x, c.y, FLOOR + 0.002);
    const head = P(c.x, c.y, FLOOR + (c.height || 1.76));
    const H = feet.y - head.y;
    if (!(H > 6)) return;
    const kit = c.kit || '#d92836', kit2 = c.kit2 || '#ffd35c';
    const skin = c.skin || '#efc7a5', hair = c.hair || '#131720';
    const swing = clamp(c.swing || 0, 0, 1);
    const boot = c.boot || '#f1f4f6';
    const back = c.facing === 'back';

    // 地面接触阴影
    ctx.save();
    ctx.translate(feet.x, feet.y + H * 0.008);
    ctx.scale(1, 0.22);
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.34);
    sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, H * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(feet.x, feet.y);
    ctx.scale(H, H);
    ctx.rotate((c.lean || 0) + (c.x > 0 ? -0.035 : 0.035));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // 双腿（远处会被球台自然遮挡）
    const legGrad = ctx.createLinearGradient(0, -0.45, 0, 0);
    legGrad.addColorStop(0, '#e4b38e'); legGrad.addColorStop(1, shade(skin, 0.82));
    ctx.fillStyle = legGrad;
    roundRect(ctx, -0.112, -0.47, 0.092, 0.42, 0.045); ctx.fill();
    roundRect(ctx, 0.020, -0.47, 0.092, 0.42, 0.045); ctx.fill();
    // 袜子与球鞋
    ctx.fillStyle = '#f4f7f8';
    roundRect(ctx, -0.108, -0.104, 0.088, 0.06, 0.018); ctx.fill();
    roundRect(ctx, 0.020, -0.104, 0.088, 0.06, 0.018); ctx.fill();
    ctx.fillStyle = boot;
    ctx.beginPath(); ctx.ellipse(-0.064, -0.025, 0.072, 0.038, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.064, -0.025, 0.072, 0.038, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(kit, 0.9);
    ctx.fillRect(-0.118, -0.032, 0.06, 0.010); ctx.fillRect(0.058, -0.032, 0.06, 0.010);

    // 短裤
    const shorts = '#0b1622';
    ctx.fillStyle = shorts;
    roundRect(ctx, -0.125, -0.515, 0.25, 0.14, 0.036); ctx.fill();
    ctx.fillStyle = rgba(kit2, 0.75);
    ctx.fillRect(-0.118, -0.51, 0.020, 0.053); ctx.fillRect(0.098, -0.51, 0.020, 0.053);

    // 球衣主体
    const jersey = ctx.createLinearGradient(-0.19, -0.82, 0.20, -0.44);
    jersey.addColorStop(0, shade(kit, 1.18)); jersey.addColorStop(0.48, kit); jersey.addColorStop(1, shade(kit, 0.72));
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.moveTo(-0.175, -0.81);
    ctx.quadraticCurveTo(-0.095, -0.855, 0, -0.825);
    ctx.quadraticCurveTo(0.095, -0.855, 0.175, -0.81);
    ctx.lineTo(0.160, -0.675);
    ctx.quadraticCurveTo(0.145, -0.535, 0.112, -0.468);
    ctx.lineTo(-0.112, -0.468);
    ctx.quadraticCurveTo(-0.145, -0.535, -0.160, -0.675);
    ctx.closePath(); ctx.fill();
    // 球衣侧边与肩部饰条
    ctx.strokeStyle = rgba(kit2, 0.88); ctx.lineWidth = 0.018;
    ctx.beginPath(); ctx.moveTo(-0.168, -0.78); ctx.quadraticCurveTo(-0.135, -0.67, -0.11, -0.50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.168, -0.78); ctx.quadraticCurveTo(0.135, -0.67, 0.11, -0.50); ctx.stroke();
    // 领口
    ctx.strokeStyle = rgba(kit2, 0.95); ctx.lineWidth = 0.018;
    ctx.beginPath(); ctx.moveTo(-0.052, -0.818); ctx.quadraticCurveTo(0, -0.785, 0.052, -0.818); ctx.stroke();

    // 号码 / 国家代码
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = c.numberColor || '#ffffff';
    ctx.font = '900 0.13px Arial, sans-serif';
    ctx.fillText(back ? '11' : (c.number || '10'), 0, -0.645);
    ctx.globalAlpha = 0.76;
    ctx.font = '700 0.042px Arial, sans-serif';
    ctx.fillText(back ? 'SPIN' : (c.country || 'WTT'), 0, -0.548);
    ctx.globalAlpha = 1;

    // 手臂：非持拍手
    drawLimb(ctx, [[-0.16, -0.78], [-0.235, -0.655], [-0.18, -0.53]], 0.054, kit, skin, c.shortSleeve);
    // 持拍手：swing 0→1 从右侧下方举到身前
    const elbow = [lerp(0.235, 0.265, swing), lerp(back ? -0.72 : -0.69, -0.735, swing)];
    const wrist = [lerp(back ? 0.275 : 0.245, 0.12, swing), lerp(back ? -0.70 : -0.565, -0.80, swing)];
    drawLimb(ctx, [[0.16, -0.78], elbow, wrist], 0.054, kit, skin, c.shortSleeve);
    // 球拍
    const padC = [wrist[0] + lerp(0.035, -0.03, swing), wrist[1] + lerp(back ? -0.065 : -0.01, -0.08, swing)];
    const ang = lerp(-0.25, -0.92, swing) + (c.racketTilt || 0);
    ctx.save();
    ctx.translate(padC[0], padC[1]); ctx.rotate(ang);
    ctx.fillStyle = '#1b2026';
    roundRect(ctx, -0.020, -0.015, 0.040, 0.092, 0.016); ctx.fill();
    ctx.fillStyle = '#f0c49e';
    ctx.beginPath(); ctx.arc(-0.006, 0.061, 0.030, 0, Math.PI * 2); ctx.fill();
    const rg = ctx.createLinearGradient(-0.08, -0.07, 0.07, 0.06);
    rg.addColorStop(0, '#ff5a59'); rg.addColorStop(1, '#bb1c2a');
    ctx.fillStyle = '#111820'; ctx.beginPath(); ctx.ellipse(0, -0.05, 0.079, 0.067, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(0, -0.058, 0.071, 0.059, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.009;
    ctx.beginPath(); ctx.arc(0, -0.058, 0.052, Math.PI * 1.08, Math.PI * 1.58); ctx.stroke();
    ctx.restore();

    // 脖子与头
    ctx.fillStyle = shade(skin, 0.92);
    roundRect(ctx, -0.040, -0.865, 0.080, 0.072, 0.025); ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(0, -0.900, 0.090, 0.098, 0, 0, Math.PI * 2); ctx.fill();

    // 头发
    ctx.fillStyle = hair;
    if (back) {
      ctx.beginPath(); ctx.ellipse(0, -0.918, 0.095, 0.094, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -0.855, 0.07, 0.06, 0, 0, Math.PI); ctx.fill();
      if (c.headband) {
        ctx.strokeStyle = c.headband; ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.ellipse(0, -0.925, 0.091, 0.070, 0, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
      }
      // 后脑发型层次
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 0.012;
      ctx.beginPath(); ctx.arc(0, -0.918, 0.062, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    } else {
      // 顶部与鬓角
      ctx.beginPath();
      ctx.moveTo(-0.092, -0.905);
      ctx.quadraticCurveTo(-0.095, -0.996, 0, -1.006);
      ctx.quadraticCurveTo(0.095, -0.996, 0.092, -0.905);
      ctx.quadraticCurveTo(0.060, -0.958, 0.024, -0.946);
      ctx.quadraticCurveTo(-0.018, -0.972, -0.055, -0.948);
      ctx.quadraticCurveTo(-0.076, -0.952, -0.092, -0.905);
      ctx.closePath(); ctx.fill();
      // 女选手马尾
      if (c.gender === 'F') {
        ctx.beginPath(); ctx.ellipse(0.086, -0.874, 0.043, 0.085, 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(kit2, 0.95);
        ctx.beginPath(); ctx.ellipse(0.086, -0.922, 0.024, 0.017, 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = hair;
      }
      // 眉眼
      ctx.fillStyle = '#2a1c16';
      ctx.beginPath(); ctx.ellipse(-0.032, -0.897, 0.009, 0.006, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.032, -0.897, 0.009, 0.006, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(45,27,20,0.75)'; ctx.lineWidth = 0.008;
      ctx.beginPath(); ctx.moveTo(-0.049, -0.914); ctx.lineTo(-0.019, -0.919); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.049, -0.914); ctx.lineTo(0.019, -0.919); ctx.stroke();
      ctx.strokeStyle = 'rgba(92,44,35,0.75)'; ctx.lineWidth = 0.007;
      ctx.beginPath(); ctx.moveTo(-0.018, -0.853); ctx.quadraticCurveTo(0, -0.846, 0.018, -0.853); ctx.stroke();
      if (c.headband) {
        ctx.strokeStyle = c.headband; ctx.lineWidth = 0.024;
        ctx.beginPath(); ctx.ellipse(0, -0.922, 0.091, 0.070, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawLimb(ctx, pts, width, sleeve, skin, shortSleeve) {
    // 上臂（球衣袖）
    ctx.strokeStyle = sleeve; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.stroke();
    // 前臂（皮肤）
    ctx.strokeStyle = skin; ctx.lineWidth = width * 0.82;
    ctx.beginPath(); ctx.moveTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
    // 手
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(pts[2][0], pts[2][1], width * 0.47, 0, Math.PI * 2); ctx.fill();
  }

  // ───────────── 游戏画布渲染器 ─────────────
  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 0; this.h = 0; this.dpr = 1;
      this.insets = { top: 150, bottom: 180 };
      this.time = 0;
      this.visual = { aiX: 0, playerX: 0, swingAi: 0, swingPlayer: 0, leanAi: 0, leanPlayer: 0 };
      this.ripples = []; this.impacts = []; this.sparks = []; this.trail = [];
      this.flash = 0; this.shake = 0;
      this.view = { x: 0, y: 150, w: 390, h: 500 };
      this.projector = null;
    }

    setInsets(top, bottom) {
      this.insets = { top: top, bottom: bottom };
      this._updateProjector();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || 390));
      const h = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || 700));
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      if (this.w === w && this.h === h && this.dpr === dpr) return;
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this._updateProjector();
    }

    _updateProjector() {
      const w = this.w || 390, h = this.h || 700;
      const top = clamp(this.insets.top, 0, h * 0.32);
      const bottomInset = clamp(this.insets.bottom, 0, h * 0.4);
      const vh = Math.max(170, h - top - bottomInset - 6);
      this.view = { x: 0, y: top, w: w, h: vh };
      const focal = Math.min(w * 1.68, vh * 1.24);
      this.projector = createProjector(w, h, {
        cam: [0, -4.2, 2.2], target: [0, 0.15, 0.12], focal: focal,
        cx: w / 2, cy: top + vh * 0.575
      });
    }

    onEvent(e) {
      if (!e) return;
      if (e.type === 'hit') {
        if (e.by === 'player') this.visual.swingPlayer = 1; else this.visual.swingAi = 1;
        this.impacts.push({ x: e.x, y: e.y, z: Math.max(0.02, e.z), by: e.by, shot: e.shot, age: 0 });
        if (e.error) this.visual.leanAi = e.by === 'ai' ? 0.04 : this.visual.leanAi;
      } else if (e.type === 'serve') {
        this.trail = [];
      } else if (e.type === 'bounce') {
        this.ripples.push({ x: e.x, y: e.y, age: 0, dur: 0.62, r0: 0.035, r1: 0.20, color: '#dff7ff', a: 0.62 });
        if (Math.abs(e.x) > K.HW - 0.07 || Math.abs(e.y) > K.HL - 0.07) {
          this.ripples.push({ x: e.x, y: e.y, age: -0.05, dur: 0.75, r0: 0.04, r1: 0.30, color: '#d8ff4f', a: 0.8 });
        }
      } else if (e.type === 'validLanding') {
        this.ripples.push({ x: e.x, y: e.y, age: 0.04, dur: 0.70, r0: 0.03, r1: 0.30, color: e.side === 'far' ? '#ffb24e' : '#d8ff4f', a: 0.78 });
      } else if (e.type === 'net') {
        this.ripples.push({ x: e.x, y: 0, age: 0, dur: 0.5, r0: 0.03, r1: 0.18, color: '#9fd8ff', a: 0.6 });
      } else if (e.type === 'point') {
        this.flash = 0.5; this.shake = 0.35;
      } else if (e.type === 'newPoint') {
        this.ripples = []; this.impacts = []; this.trail = []; this.visual.leanAi = 0;
      }
    }

    draw(match, dt) {
      this.resize();
      const ctx = this.ctx, W = this.w, H = this.h, P = this.projector;
      if (!P || !ctx) return;
      dt = Math.min(0.05, Math.max(0, dt || 0));
      this.time += dt;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // 更新视觉缓冲
      const v = this.visual;
      if (match) {
        const lerpK = 1 - Math.exp(-dt * 11);
        v.aiX += (match.ai.x - v.aiX) * lerpK;
        v.playerX += (match.player.x - v.playerX) * lerpK;
        v.swingAi = Math.max(0, v.swingAi - dt * 4.6);
        v.swingPlayer = Math.max(0, v.swingPlayer - dt * 4.6);
        v.leanAi *= Math.exp(-dt * 2.5);
        v.leanPlayer *= Math.exp(-dt * 2.5);
        if (match.phase === 'rally' && match.ball && !match.ball.dead) {
          for (const tr of this.trail) tr.life -= dt * 4.2;
          this.trail = this.trail.filter(tr => tr.life > 0);
          this.trail.unshift({ x: match.ball.x, y: match.ball.y, z: match.ball.z, life: 1 });
          if (this.trail.length > 15) this.trail.length = 15;
        } else if (match.phase !== 'rally') {
          for (const tr of this.trail) tr.life -= dt * 6;
          this.trail = this.trail.filter(tr => tr.life > 0);
        }
      }
      this.flash = Math.max(0, this.flash - dt * 2.4);
      this.shake = Math.max(0, this.shake - dt * 2.2);

      ctx.save();
      if (this.shake > 0) {
        ctx.translate((Math.random() - 0.5) * this.shake * 5, (Math.random() - 0.5) * this.shake * 3);
      }
      drawArena(ctx, W, H, P, this.time);

      if (match) {
        // 远侧对手（画在球台之前，腿和下半身会被球台遮住）
        const opp = match.opponent;
        drawCharacter(ctx, P, {
          x: v.aiX, y: 1.84, kit: opp.kit, kit2: opp.kit2, skin: opp.skin || '#efc7a5', hair: opp.hair || '#131720',
          number: opp.number, country: opp.country, facing: 'front', gender: opp.gender, swing: v.swingAi,
          lean: -v.leanAi, height: 1.78, headband: opp.id === 'wangcq' ? '#ffd35c' : (opp.gender === 'F' ? null : '#f4f7fb')
        });

        // 台面与球网
        drawTable(ctx, P, this.time);
        drawNet(ctx, P, this.time);

        // 落点波纹（在台面上）
        this._drawRipples(ctx, P, dt);
        // 近侧玩家（背影）
        drawCharacter(ctx, P, {
          x: v.playerX, y: -2.72, kit: '#0f3c57', kit2: '#d8ff4f', skin: '#efc7a5', hair: '#151820',
          facing: 'back', swing: v.swingPlayer, height: 1.78, lean: v.leanPlayer, headband: '#d8ff4f',
          numberColor: '#f2ffd0'
        });

        // 球影、拖尾、球
        if (match.ball) this._drawBall(ctx, P, match.ball, match);
        this._drawSparks(ctx, P, dt);
      }
      ctx.restore();

      // 得分瞬间的柔光
      if (this.flash > 0) {
        ctx.fillStyle = 'rgba(206,243,255,' + (this.flash * 0.10) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      // 上下暗角，让 HUD 与场地自然衔接
      const topFade = ctx.createLinearGradient(0, 0, 0, this.view.y + 70);
      topFade.addColorStop(0, 'rgba(3,11,19,0.94)'); topFade.addColorStop(1, 'rgba(3,11,19,0)');
      ctx.fillStyle = topFade; ctx.fillRect(0, 0, W, this.view.y + 70);
      const botStart = H - this.insets.bottom - 40;
      if (botStart < H) {
        const botFade = ctx.createLinearGradient(0, botStart, 0, H);
        botFade.addColorStop(0, 'rgba(3,11,19,0)'); botFade.addColorStop(0.55, 'rgba(3,11,19,0.88)'); botFade.addColorStop(1, 'rgba(3,11,19,0.98)');
        ctx.fillStyle = botFade; ctx.fillRect(0, botStart, W, H - botStart + 1);
      }
    }

    _drawRipples(ctx, P, dt) {
      for (const r of this.ripples) {
        r.age += dt;
        const p = P(r.x, r.y, 0.004);
        const t = clamp(r.age / r.dur, 0, 1);
        const rad = lerp(r.r0, r.r1, 1 - Math.pow(1 - t, 2.3));
        const rx = rad * p.s, ry = rx * 0.33;
        const alpha = (1 - t) * r.a;
        if (alpha <= 0) continue;
        ctx.save();
        ctx.strokeStyle = rgba(r.color, alpha);
        ctx.lineWidth = Math.max(1.2, 2.4 * (1 - t));
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      this.ripples = this.ripples.filter(r => r.age < r.dur + 0.1);
    }

    _drawBall(ctx, P, b, match) {
      // 拖尾
      for (let i = this.trail.length - 1; i >= 0; i--) {
        const tr = this.trail[i];
        const pp = P(tr.x, tr.y, tr.z);
        const rr = Math.max(2.2, pp.s * 0.022) * (0.35 + 0.65 * tr.life);
        ctx.beginPath(); ctx.arc(pp.x, pp.y, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,161,71,' + (0.17 * tr.life * (1 - i / Math.max(1, this.trail.length))) + ')';
        ctx.fill();
      }

      // 落点投影
      const onTable = !b.dead && b.z > -0.05 && Math.abs(b.x) <= K.HW + 0.35 && Math.abs(b.y) <= K.HL + 0.25;
      let sh;
      if (onTable) sh = P(b.x, b.y, 0.003); else sh = P(b.x, b.y, FLOOR + 0.004);
      const hgt = onTable ? Math.max(0, b.z) : 0.1;
      const shScale = onTable ? sh.s : sh.s * 0.9;
      const shAlpha = onTable ? clamp(0.34 - hgt * 0.16, 0.04, 0.3) : clamp(0.24 - Math.max(0, b.z - FLOOR) * 0.12, 0.03, 0.2);
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.scale(1, onTable ? 0.36 : 0.28);
      const sr = Math.max(5, shScale * 0.045) * (1 + Math.min(1.4, hgt) * 0.45);
      ctx.beginPath(); ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,' + shAlpha + ')'; ctx.fill();
      ctx.restore();

      // 球体
      const bp = P(b.x, b.y, b.z);
      const r = Math.max(4.5, bp.s * 0.031);
      ctx.save();
      ctx.shadowColor = 'rgba(255,145,45,0.92)'; ctx.shadowBlur = r * 2.4;
      const bg = ctx.createRadialGradient(bp.x - r * 0.34, bp.y - r * 0.38, r * 0.1, bp.x, bp.y, r);
      bg.addColorStop(0, '#fffbd6'); bg.addColorStop(0.30, '#ffd36d'); bg.addColorStop(0.68, '#ff9a3c'); bg.addColorStop(1, '#ed5e1d');
      ctx.beginPath(); ctx.arc(bp.x, bp.y, r, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(134,52,8,0.55)'; ctx.lineWidth = Math.max(0.8, r * 0.13);
      ctx.beginPath(); ctx.arc(bp.x + r * 0.18, bp.y, r * 0.82, -0.95, 0.95); ctx.stroke();
      ctx.beginPath();
      ctx.arc(bp.x - r * 0.35, bp.y - r * 0.30, r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.fill();
      ctx.restore();
    }

    _drawSparks(ctx, P, dt) {
      // 新击球：转成屏幕粒子
      for (const im of this.impacts) {
        const p = P(im.x, im.y, im.z);
        const cols = im.by === 'player' ? ['#d8ff4f', '#f7ffd6', '#6ce4ff'] : ['#ffb24e', '#ffe1a3', '#ff6b5e'];
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2, sp = 55 + Math.random() * 150;
          this.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.32 + Math.random() * 0.20, max: 0.52, color: cols[i % cols.length], size: 1.2 + Math.random() * 1.8 });
        }
        this.ripples.push({ x: im.x, y: im.y, age: 0, dur: 0.33, r0: 0.025, r1: 0.13, color: cols[0], a: 0.7 });
      }
      this.impacts = [];
      for (const s of this.sparks) {
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 310 * dt; s.vx *= Math.exp(-2.1 * dt);
      }
      this.sparks = this.sparks.filter(s => s.life > 0);
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of this.sparks) {
        const a = clamp(s.life / s.max, 0, 1);
        ctx.strokeStyle = rgba(s.color, a);
        ctx.lineWidth = s.size;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.018, s.y - s.vy * 0.018); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ───────────── 首页动态主视觉 ─────────────
  function drawHero(canvas, t, opponent) {
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(1, Math.round(rect.width)), H = Math.max(1, Math.round(rect.height));
    if (W < 30 || H < 30) return;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const focal = Math.min(W * 1.18, H * 1.78);
    const P = createProjector(W, H, {
      cam: [0, -4.2, 2.2], target: [0, 0.15, 0.12], focal: focal,
      cx: W * 0.50, cy: H * 0.525
    });
    ctx.save();
    drawArena(ctx, W, H, P, t, { hero: true, glowY: H * 0.30 });
    // 圆形霓虹装饰
    ctx.save();
    ctx.strokeStyle = 'rgba(216,255,79,0.22)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(W * 0.78, H * 0.22, W * 0.25, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
    ctx.strokeStyle = 'rgba(73,220,255,0.25)'; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.22, W * 0.34, Math.PI * 1.14, Math.PI * 1.78); ctx.stroke();
    ctx.restore();

    // 远处球员剪影（UR 王楚钦）
    const opp = opponent || (root.TTData && root.TTData.BY_ID.wangcq) || { kit: '#d92836', kit2: '#ffd35c', number: '02', country: 'CHN', gender: 'M', mark: '钦' };
    const swing = Math.pow(Math.max(0, Math.sin(t * 2.2)), 8) * 0.85;
    drawCharacter(ctx, P, {
      x: 0.22, y: 1.84, kit: opp.kit, kit2: opp.kit2, skin: opp.skin || '#efc7a5', hair: opp.hair || '#131720',
      number: opp.number, country: opp.country, facing: 'front', gender: opp.gender, swing: swing, height: 1.76, headband: '#ffd35c'
    });
    drawTable(ctx, P, t, { hero: true });
    drawNet(ctx, P, t);

    // 来回弹跳的球
    const u = (t * 0.19) % 1;
    const phase = (1 - Math.cos(u * Math.PI * 2)) / 2;
    const x = Math.sin(u * Math.PI * 2 + 0.55) * 0.36;
    const y = lerp(-1.15, 0.99, phase);
    const z = Math.abs(Math.sin(u * Math.PI * 2)) * 0.36 + 0.022;
    for (let i = 7; i >= 1; i--) {
      const uu = (u - i * 0.010 + 1) % 1;
      const ph2 = (1 - Math.cos(uu * Math.PI * 2)) / 2;
      const xx = Math.sin(uu * Math.PI * 2 + 0.55) * 0.36;
      const yy = lerp(-1.15, 0.99, ph2);
      const zz = Math.abs(Math.sin(uu * Math.PI * 2)) * 0.36 + 0.022;
      const tp = P(xx, yy, zz);
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 2 + (7 - i) * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,164,71,' + (0.055 * (7 - i)) + ')'; ctx.fill();
    }
    const sp = P(x, y, z);
    // 球在台面的影子
    const pp = P(x, y, 0.005);
    const shA = clamp(0.32 - z * 0.25, 0.05, 0.3);
    ctx.save(); ctx.translate(pp.x, pp.y); ctx.scale(1, 0.33);
    ctx.beginPath(); ctx.arc(0, 0, 5 + z * 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,' + shA + ')'; ctx.fill(); ctx.restore();
    const r = Math.max(5, sp.s * 0.035);
    ctx.save(); ctx.shadowColor = 'rgba(255,145,45,0.95)'; ctx.shadowBlur = r * 3;
    const bg = ctx.createRadialGradient(sp.x - r * .35, sp.y - r * .38, r * .08, sp.x, sp.y, r);
    bg.addColorStop(0, '#fffbd8'); bg.addColorStop(.32, '#ffd56e'); bg.addColorStop(.7, '#ff9a3d'); bg.addColorStop(1, '#e85a1b');
    ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
    ctx.restore();

    // 右下角前景球拍
    ctx.save();
    ctx.translate(W * 0.84, H * 0.755); ctx.rotate(-0.44);
    ctx.fillStyle = '#151b23'; roundRect(ctx, -W * .027, H * .02, W * .054, H * .35, W * .03); ctx.fill();
    const rg = ctx.createLinearGradient(-W * .13, -H * .2, W * .11, H * .11);
    rg.addColorStop(0, '#ff665d'); rg.addColorStop(.5, '#e22e3a'); rg.addColorStop(1, '#921a29');
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#0c1219'; ctx.beginPath(); ctx.ellipse(0, 0, W * .14, H * .235, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(0, -2, W * .127, H * .215, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.23)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -2, W * .104, Math.PI * 1.10, Math.PI * 1.55); ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  const API = { createProjector: createProjector, GameRenderer: GameRenderer, drawHero: drawHero, _drawArena: drawArena, _drawTable: drawTable, _drawNet: drawNet, _drawCharacter: drawCharacter };
  root.SpinRender = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
