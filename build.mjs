// 零依赖打包：把样式与脚本内联成可直接双击 / 上传的单文件 index.html
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

let html = read('src/index.template.html');
const css = read('src/styles.css');
const data = read('src/data.js');
const engine = read('src/engine.js');
const renderer = read('src/renderer.js');
const effects = read('src/effects.js');
const app = read('src/app.js');

// 将 20 张选手真人头像（WebP，透明底）内联为 data URL，保持最终 index.html 单文件可离线运行。
const photoIds = ['sora','wangcq','felix','harimoto','hugo','lin','moregard','jang','togeshi','alexis','sys','wmy','miwa','wangyd','kuaiman','hayata','chenxt','chenyi','sato','otomo'];
const photos = {};
for (const id of photoIds) {
  const bytes = readFileSync(join(root, 'assets/players', `${id}.webp`));
  photos[id] = 'data:image/webp;base64,' + bytes.toString('base64');
}
const photosScript = 'window.TTPhotos = ' + JSON.stringify(photos) + ';';

// 防止内联脚本意外截断
for (const [name, src] of [['data', data], ['engine', engine], ['renderer', renderer], ['app', app]]) {
  if (/<\/script/i.test(src)) throw new Error(`${name} contains a closing script tag`);
}

html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__PHOTOS__*/', () => photosScript);
html = html.replace('/*__DATA__*/', () => data);
html = html.replace('/*__ENGINE__*/', () => engine);
html = html.replace('/*__RENDERER__*/', () => renderer);
html = html.replace('/*__EFFECTS__*/', () => effects);
html = html.replace('/*__APP__*/', () => app);

const out = join(root, 'index.html');
writeFileSync(out, html, 'utf8');
console.log(`built index.html (${(statSync(out).size / 1024).toFixed(1)} KB)`);
