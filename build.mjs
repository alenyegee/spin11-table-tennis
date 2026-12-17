// 零依赖打包：样式、脚本与头像内联进 index.html；技能动画作为 assets/skills/*.mp4 随目录提供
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

// 将 20 张选手真人头像（WebP，透明底）内联为 data URL，index.html 离线也能显示全部头像。
const photoIds = ['sora','wangcq','felix','harimoto','hugo','lin','moregard','jang','togeshi','alexis','sys','wmy','miwa','wangyd','kuaiman','hayata','chenxt','chenyi','sato','otomo'];
const photos = {};
for (const id of photoIds) {
  const bytes = readFileSync(join(root, 'assets/players', `${id}.webp`));
  photos[id] = 'data:image/webp;base64,' + bytes.toString('base64');
}
const photosScript = 'window.TTPhotos = ' + JSON.stringify(photos) + ';';

// 技能得分动画（H.264/AAC）以独立 MP4 文件加载：iOS / 微信 WKWebView 不能可靠播放 data:video 或 blob:video。
// 先找与 index.html 同目录的 assets/skills/*.mp4；若部署时只上传了 index.html，再回退到公开的 GitHub Pages 资源。
const skillVideos = {}, skillVideosFallback = {};
for (const [key, file] of [['wang', 'assets/skills/wang-blast.mp4'], ['jiang', 'assets/skills/general-sword.mp4']]) {
  const bytes = readFileSync(join(root, file));
  if (bytes.length < 50000) throw new Error(`${file} 视频过小，疑似转码失败`);
  skillVideos[key] = file;
  skillVideosFallback[key] = 'https://alenyegee.github.io/spin11-table-tennis/' + file;
}
const skillVideosScript = 'window.TTSkillVideos = ' + JSON.stringify(skillVideos) + '; window.TTSkillVideosFallback = ' + JSON.stringify(skillVideosFallback) + ';';

// 防止内联脚本意外截断
for (const [name, src] of [['data', data], ['engine', engine], ['renderer', renderer], ['app', app]]) {
  if (/<\/script/i.test(src)) throw new Error(`${name} contains a closing script tag`);
}

html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__PHOTOS__*/', () => photosScript);
html = html.replace('/*__SKILLVIDEOS__*/', () => skillVideosScript);
html = html.replace('/*__DATA__*/', () => data);
html = html.replace('/*__ENGINE__*/', () => engine);
html = html.replace('/*__RENDERER__*/', () => renderer);
html = html.replace('/*__EFFECTS__*/', () => effects);
html = html.replace('/*__APP__*/', () => app);

const out = join(root, 'index.html');
writeFileSync(out, html, 'utf8');
console.log(`built index.html (${(statSync(out).size / 1024).toFixed(1)} KB)`);
