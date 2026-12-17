# 图片来源、技能动画素材与授权说明 · Credits

本项目包含两类第三方素材：**20 位选手的真人头像** 与 **两段技能得分动画视频**。它们的版权均不属于本项目 MIT License 的授权范围，说明如下。

## 来源

- WTT 官网球员页：<https://www.worldtabletennis.com/players>
- WTT 官网前端使用的公开球员头像索引 JSON（headShot 字段）：
  <https://wtt-web-frontdoor-cthahjeqhbh6aqe3.a01.azurefd.net/websitestaticapifiles/general/all_player_profile_pics.json>
- 实际下载尺寸：400 × 640 PNG（透明底）。项目裁切为 400 × 610、缩放并压缩成 360 × 549 的透明底 WebP（`assets/players/<id>.webp`，20 张合计约 0.64 MB），并在构建时内联进 `index.html`。

| 选手 | 协会 | 登场印记 | 原始头像（WTT 官方 CDN） |
| --- | --- | --- | --- |
| 松岛辉空 | JPN | 星 | [WTT 官方球员头像 #135996](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/135996_Headshot_R_Sora%20MATSUSHIMA.png>) |
| 王楚钦 | CHN | 龙 | [WTT 官方球员头像 #121558](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/121558_Headshot_R_WANG_Chuqin.png>) |
| 费利克斯·勒布伦 | FRA | 电 | [WTT 官方球员头像 #135977](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/135977_HEADSHOT_R_Felix_LEBRUN.png>) |
| 张本智和 | JPN | 雷 | [WTT 官方球员头像 #123980](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/123980_Headshot_R_Tomokazu%20HARIMOTO.png>) |
| 雨果·卡尔德拉诺 | BRA | 森 | [WTT 官方球员头像 #115641](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/115641_Headshot_R_Hugo_CALDERANO.png>) |
| 林昀儒 | TPE | 澜 | [WTT 官方球员头像 #121582](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/121582_Headshot_R_LIN_Yun_Ju.png>) |
| 特鲁斯·莫雷加德 | SWE | 六 | [WTT 官方球员头像 #122044](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/122044_Headshot_R_MOREGARD_Truls.png>) |
| 张禹珍 | KOR | 岩 | [WTT 官方球员头像 #114936](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/114936_Headshot_R_JANG_Woojin.png>) |
| 户上隼辅 | JPN | 驰 | [WTT 官方球员头像 #133694](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/133694_HEADSHOT_R_Shunsuke_TOGAMI.png>) |
| 艾利克斯·勒布伦 | FRA | 潮 | [WTT 官方球员头像 #132992](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/132992_HEADSHOT_R_LEBRUN_Alexis.png>) |
| 孙颖莎 | CHN | 阳 | [WTT 官方球员头像 #131163](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/131163_HEADSHOT_R_SUN_Yingsha.png>) |
| 王曼昱 | CHN | 霜 | [WTT 官方球员头像 #121411](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/121411_Headshot_R_WANG_Manyu.png>) |
| 张本美和 | JPN | 樱 | [WTT 官方球员头像 #136711](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/136711_Headshot_R_Miwa%20HARIMOTO.png>) |
| 王艺迪 | CHN | 焰 | [WTT 官方球员头像 #124110](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/124110_Headshot_R_WANG_Yidi.png>) |
| 蒯曼 | CHN | 涟 | [WTT 官方球员头像 #135049](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/135049_Headshot_R_KUAI_Man.png>) |
| 早田希娜 | JPN | 蝶 | [WTT 官方球员头像 #123672](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/123672_Headshot_R_HAYATA_Hina.png>) |
| 陈幸同 | CHN | 镜 | [WTT 官方球员头像 #121403](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/121403_Headshot_R_CHEN_Xingtong.png>) |
| 陈熠 | CHN | 虹 | [WTT 官方球员头像 #132132](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/132132_Headshot_R_CHEN_Yi.png>) |
| 佐藤瞳 | JPN | 雪 | [WTT 官方球员头像 #122261](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/122261_HEADSHOT_R_SATO_Hitomi%20.png>) |
| 大藤沙月 | JPN | 月 | [WTT 官方球员头像 #133405](<https://wttsimfiles.blob.core.windows.net/wtt-media/photos/400px/133405_Headshot_R_Satsuki%20ODO.png>) |

> 上表 URL 中的空格已编码为 `%20`。WTT 的头像 CDN 链接可能随官网更新而变化；若个别链接失效，可在 WTT 官网球员页重新获取。

## 技能得分动画视频

以下两段视频由项目维护者（用户）于 2026-12-17 提供，原始文件位于仓库的 `assets/skills/source/`：

| 使用位置 | 原始文件 | 提供时规格 | 网页转码版（随 index 一起部署） |
| --- | --- | --- | --- |
| 玩家技能 **王之爆冲** 命中得分 | `assets/skills/source/wzbc.mp4` | 720×720，3.307 秒，HEVC + AAC | `assets/skills/wang-blast.mp4` — H.264 High + AAC，720×720，3.307 秒，约 248 KB |
| 玩家技能 **将军拔剑** 命中得分 | `assets/skills/source/jjbj.mp4` | 1280×720，5.733 秒，HEVC + AAC | `assets/skills/general-sword.mp4` — H.264 High + AAC，960×540，5.733 秒，约 867 KB |

- 转码只做浏览器兼容性处理（HEVC → H.264、缩放画幅、AAC 音频、faststart），未改变内容。`node build.mjs` 只在 `index.html` 中写入相对 URL（`assets/skills/*.mp4`）；转码版文件随 `index.html` 一起部署并由 `<video>` 直接加载，原片不参与游戏运行。为兼容 iOS 微信，不把视频内联为 data URI 或 blob URL。
- 片源为电视转播比赛画面，画面中可见赛事品牌、转播台标、赞助商及现场声音；其著作权、广播权、肖像权等归原赛事组织、转播方、赞助商、参赛选手及其他权利人所有。本项目仅按维护者提供用于非官方、非商业的球迷游戏演出，**不主张任何所有权，也不代表上述权利人的认可或背书**。
- 如你是相关权利人并希望替换、署名或移除素材，请通过 GitHub Issue 联系仓库维护者（alenyegee）。商业发行前请自行确认并获得适用授权，或替换 `assets/skills/` 中对应视频后重新运行 `node build.mjs`。
- 只有技能命中并直接得分时才会播放对应动画；未命中（球出界 / 被防回）及遮挡发球得分均不播放这两段视频。

## 真人头像的授权与使用边界（重要）

- **这些真人头像的著作权、肖像权及相关权益归 WTT、原摄影师及选手本人所有**，不属于本项目 MIT License 的授权范围。
- 本项目为**非官方、非商业的球迷开源作品**，照片仅用于识别对阵选手、展示抽卡角色，不代表 WTT、ITTF 或任何选手的官方合作、赞助或背书。
- 除上述真人头像和两段技能动画外，游戏 UI、卡面、登场特效、文字与代码均为本项目原创（字体使用系统字体）；未主动打包其他 WTT 官方素材。
- 如你是照片的权利人并希望调整署名、替换或移除某张图片，请通过 GitHub Issue 联系仓库维护者（alenyegee），我们会尽快处理。
- 如果你的使用场景需要商业发行，请自行确认并取得适用的图片 / 肖像授权，或将 `assets/players/` 替换为已获授权的照片并重新运行 `node build.mjs`。

## 排名与积分

- 排名与积分：WTT 世界乒联 **2026 年第 51 周** 世界排名（2026-12-14 更新），据[光明网转载 WTT 排名报道](https://m.gmw.cn/2026-12/14/content_1304595081.htm)所附榜单整理。
- 选手评分、打法类型、特效主题、登场称号与台词为本作原创玩法设定，不代表官方数据。
