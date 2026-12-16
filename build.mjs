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
const app = read('src/app.js');

// 防止内联脚本意外截断
for (const [name, src] of [['data', data], ['engine', engine], ['renderer', renderer], ['app', app]]) {
  if (/<\/script/i.test(src)) throw new Error(`${name} contains a closing script tag`);
}

html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__DATA__*/', () => data);
html = html.replace('/*__ENGINE__*/', () => engine);
html = html.replace('/*__RENDERER__*/', () => renderer);
html = html.replace('/*__APP__*/', () => app);

const out = join(root, 'index.html');
writeFileSync(out, html, 'utf8');
console.log(`built index.html (${(statSync(out).size / 1024).toFixed(1)} KB)`);
