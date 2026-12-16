// 生成 600×600 微信分享封面 share-card.png
// 用法：先运行 UI 冒烟测试生成 test-output/04-draw-result.png，并确保 docs/preview-*.png 存在；
//       npm install --no-save playwright-core && node scripts/make-share-card.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium = null;
for (const mod of ['playwright-core', path.join(root, '.tools/node_modules/playwright-core')]) {
  try { ({ chromium } = require(mod)); break; } catch (e) { /* try next */ }
}
if (!chromium) throw new Error('请先安装 playwright-core：npm install --no-save playwright-core');
const b64 = rel => 'data:image/png;base64,' + fs.readFileSync(path.join(root, rel)).toString('base64');
const left = b64('test-output/04-draw-result.png');
const mid = b64('docs/preview-showcase.png');
const right = b64('docs/preview-game.png');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box} html,body{margin:0;width:600px;height:600px;overflow:hidden;font-family:"Microsoft YaHei","PingFang SC",Arial,sans-serif;color:#f2f8fb}
body{position:relative;background:radial-gradient(70% 70% at 18% 0%,#15485f 0%,transparent 58%),radial-gradient(55% 60% at 92% 100%,rgba(65,112,190,.36) 0%,transparent 66%),linear-gradient(155deg,#06131f 0%,#081b2a 52%,#050e17 100%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(150,215,240,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(150,215,240,.055) 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(circle at 55% 58%,#000,transparent 88%)}
.top{position:absolute;left:34px;top:24px;display:flex;align-items:center;gap:9px;font-family:"Arial Black",Arial,sans-serif;font-style:italic;font-size:18px;letter-spacing:.5px}.ball{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#fff8ca,#ffc44f 38%,#ff7c22 78%,#bd4a0c);box-shadow:0 0 15px rgba(255,156,60,.8)}.top b{color:#d8ff4f}.top span.cn{font-family:"Microsoft YaHei";font-style:normal;font-size:11px;font-weight:600;color:#8dabbd;letter-spacing:1.5px;margin-left:2px}
.tag{position:absolute;right:32px;top:26px;padding:6px 12px;border-radius:999px;border:1px solid rgba(216,255,79,.36);background:rgba(216,255,79,.09);color:#dcf28a;font-size:12px;font-weight:700;letter-spacing:2px}
.copy{position:absolute;left:34px;top:65px;z-index:5}.eyebrow{font-size:11px;letter-spacing:3px;color:#9ec4d8;font-weight:700;margin-bottom:4px}
h1{margin:0;font-size:62px;line-height:1.04;letter-spacing:-2.5px;font-weight:900;text-shadow:0 8px 28px rgba(0,0,0,.4)}h1 span{color:#d8ff4f;display:block}
.sub{font-size:15px;line-height:1.62;color:#b9d0de;margin-top:12px;letter-spacing:.3px}.sub b{color:#bfefff}
.badges{position:absolute;right:32px;top:74px;display:flex;flex-direction:column;gap:8px;align-items:flex-end;z-index:5}.badges span{font-size:12px;color:#c7dde9;background:rgba(8,25,39,.62);border:1px solid rgba(172,222,244,.16);padding:5px 9px;border-radius:999px}.badges span b{color:#d8ff4f}
.shot{position:absolute;border-radius:19px;overflow:hidden;border:1.5px solid rgba(178,225,245,.35);box-shadow:0 22px 45px rgba(0,0,0,.58),0 0 0 3px rgba(8,22,33,.8);background:#07121c}.shot img{display:block;width:100%;height:auto}
.left{left:27px;top:332px;width:118px;transform:rotate(-7deg);opacity:.96}.right{left:455px;top:332px;width:118px;transform:rotate(7deg);opacity:.96}
.mid{left:226px;top:280px;width:148px;z-index:4;border-color:rgba(151,171,255,.78);box-shadow:0 26px 55px rgba(0,0,0,.64),0 0 0 3px rgba(10,12,34,.9),0 40px 44px rgba(111,137,255,.28)}
.mid-badge{position:absolute;left:226px;top:260px;z-index:6;padding:4px 10px;border-radius:9px;background:linear-gradient(135deg,#f2edff,#9b92ff);color:#151134;font-weight:900;font-size:14px;box-shadow:0 4px 14px rgba(0,0,0,.3);transform:rotate(-3deg)}
.foot{position:absolute;left:34px;bottom:20px;z-index:8;display:flex;align-items:center;gap:8px;font-size:11px;color:#bdd8e6;font-weight:600;letter-spacing:.3px;text-shadow:0 1px 5px #000}.foot i{width:5px;height:5px;border-radius:50%;background:#d8ff4f;box-shadow:0 0 8px rgba(216,255,79,.7);display:block}.caption{position:absolute;right:32px;bottom:20px;z-index:8;font-size:10px;color:#8eafc3;letter-spacing:.3px;text-shadow:0 1px 5px #000}
.arc{position:absolute;left:206px;top:224px;width:190px;height:200px;border-radius:50%;border:1px solid rgba(151,171,255,.22);z-index:2}.arc.b{width:250px;height:260px;left:176px;top:194px;border-color:rgba(151,171,255,.1)}
</style></head><body><div class="grid"></div><div class="arc"></div><div class="arc b"></div>
<div class="top"><span class="ball"></span>SPIN <b>11</b><span class="cn">旋球十一</span></div><div class="tag">WTT TOP 10 · 11分制</div>
<div class="copy"><div class="eyebrow">TABLE TENNIS · DRAW &amp; PLAY</div><h1>旋出你的<span>制胜分。</span></h1><div class="sub">抽一位 WTT 世界前十真人球星，<br><b>解锁专属登场秀。</b></div></div>
<div class="badges"><span>20 位真人对手 · <b>男女单打 TOP 10</b></span><span>20 套抽卡演出 · <b>绝不重样</b></span><span>无需下载 · <b>微信打开即玩</b></span></div>
<div class="mid-badge">SSR · 电光石火</div>
<div class="shot left"><img src="${left}"></div><div class="shot right"><img src="${right}"></div><div class="shot mid"><img src="${mid}"></div>
<div class="foot"><i></i>标准球台 · 真实旋转 · 11 分制</div><div class="caption">排名截至 2026.12.14 · 非官方球迷作品</div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await (await browser.newContext({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 })).newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(root, 'share-card.png') });
await browser.close();
console.log('share-card.png generated');
