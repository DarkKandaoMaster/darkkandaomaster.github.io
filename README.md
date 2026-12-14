# 砍刀的个人网站

砍刀 / DarkKandaoMaster 的个人网站，原生 HTML、CSS 和 JavaScript，3D 房间用 Three.js。

网站：[darkkandaomaster.com](https://darkkandaomaster.com/)

| 页面            | 内容                                                                                    |
| --------------- | --------------------------------------------------------------------------------------- |
| `index.html`    | 首页：首屏壁纸、打招呼、经历、AI 对我的评价、相册、提问墙、联系方式（宽屏一屏一页翻页） |
| `projects.html` | 作品：QuickSay、LineHush、Agent Skills、小脚本和其它项目（宽屏一屏一页翻页）            |
| `room.html`     | 3D 房间：屋里的物件对应网站的各个板块，没有 WebGL 时显示截图和清单                      |
| `hangout.html`  | 推门之后：房间门后面的 2D 小屋，可以让小人走动、坐下、打招呼、扔纸飞机                  |
| `blog/`         | 博客（暂时没有文章，目前不在导航里）                                                    |
| `resume.html`   | 公开版简历（隐去真实姓名和电话），可下载 PDF                                            |
| `404.html`      | 找不到页面                                                                              |

另有一个独立小页面 `pelican-ride.html`（「鹈鹕慢游」），没有任何页面链接它，是有意不挂链接的；`assets/files/` 里的 pptx 同样只通过直链下载、不挂链接。两者都照常发布，别当成遗留文件删掉。

所有字体、图片和 Three.js 都在本地托管，不请求第三方服务，没有统计和 Cookie。禁用 JavaScript 时内容照样完整可读。

## 目录

| 目录                 | 内容                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `assets/`            | 样式、脚本、字体、图片、简历 PDF、提问墙数据、Three.js（全部会发布）                                                       |
| `assets/js/intro/`   | 首页「你好」页的开场动画：`index.js` 入口，`cutin.js` 横带特写，`loop.js` 纸飞机绕圈                                       |
| `assets/js/paged.js` | 首页和作品页共用的宽屏「一屏一页」翻页引擎，页面脚本继承它；`assets/js/common.js` 是几个页面共用的小功能（导航气泡、摸头） |
| `assets/files/`      | 直链下载的文件，不挂链接                                                                                                   |
| `blog/`              | 博客页                                                                                                                     |
| `scripts/`           | 开发服务器、构建、语法检查、导出 PDF/分享图、字体裁剪和缺字检查、提问墙数据、Three.js 更新                                 |
| `tests/`             | Playwright 浏览器测试                                                                                                      |
| `docs/`              | 内容与素材来源说明                                                                                                         |
| `private/`（不入库） | 本地素材和私人文件，含真实信息不发布，说明见 `private/README.md`                                                           |

## 本地预览

需要 Node.js 22 或更新版本。

```bash
npm ci
npm run dev
```

打开 `http://127.0.0.1:4173`。

## 验证与构建

```bash
npm run check
npm run format:check
npm test
npm run build
```

`npm run check` 对 `assets/js/`、`scripts/`、`tests/` 和根目录的脚本跑 `node --check`（`scripts/check.mjs`）。浏览器测试在 Windows 默认使用已安装的 Microsoft Edge，其他系统先执行 `npx playwright install chromium`。`npm run build` 只把公开文件复制到 `dist/`，清单在 `scripts/site-files.mjs`。

## 更新内容

| 内容                                               | 位置                                                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 首页文字、时间线、相册、提问墙的置顶便签、联系方式 | `index.html`                                                                                                                                       |
| 首页那句会换的话、用量热力图的数据                 | `assets/js/home.js`                                                                                                                                |
| 作品（Star 数、下载数、版本号是手写在页面里的）    | `projects.html`                                                                                                                                    |
| 房间里的物件和说明                                 | `assets/js/room.js` 的 `ITEMS`，以及 `room.html` 里无脚本时的清单                                                                                  |
| 推门之后：小人说的话、展品                         | `assets/js/dorm.js`、`hangout.html`                                                                                                                |
| 简历                                               | `resume.html`                                                                                                                                      |
| 四个新页面的样式和交互                             | `assets/css/base.css`（四页共用），以及 `assets/css/` 和 `assets/js/` 下的 `home` / `work` / `room` / `dorm`（分别对应首页、作品、房间、推门之后） |
| 「你好」页的开场动画                               | `assets/js/intro/`                                                                                                                                 |
| 简历、404、博客的样式和交互                        | `assets/css/site.css`、`assets/css/resume.css`、`assets/js/site.js`（博客顶栏的时钟和滚动分隔线）                                                  |

提问墙用本仓库的 GitHub Issues 记录，不需要后端：

- 访客写完扔出去，便签上有一个链接，点开是填好标题（「提问：……」）的新建 issue 页面，访客用自己的 GitHub 账号提交。
- 回答：在那个 issue 下面评论，然后把它关闭（Close as completed）。关闭后 GitHub Actions 会重新发布，`scripts/wall.mjs` 把「标题以『提问：』开头、已完成、有站长评论」的 issue 取成 `assets/data/wall.json`，首页把它们贴到墙上。回答取站长的最后一条评论。
- 不想展示的：关闭时选 Close as not planned，或者直接删掉。
- 仓库里的 `assets/data/wall.json` 保持 `[]`，真实内容只在发布时生成；本地想看效果运行 `npm run wall`。

推门之后的在线人数和访客还没接，接口留在 `assets/js/dorm.js` 的 `setOnline(n)`。

改完文字后要做的事：

1. **字体**：标题字体是 Noto Serif SC 的子集，只包含用它显示的字。新增文字后重新裁剪（需要 Python 和 fonttools、brotli）。保持 `npm run dev` 运行，另开终端执行：

   ```bash
   npm run font:chars
   python scripts/subset-fonts.py <字体源文件目录>
   npm run font:check
   ```

   第一条用浏览器找出四个新页面里实际用标题宋体显示的字，写进 `scripts/song-chars.txt`；第二条按它裁出 `kandao-song.woff2`，并给简历、404、博客裁另外三个字体；第三条打开各个页面，确认用两款宋体显示的字在裁好的字体里都有（没有缺字）。
   源文件从 [google/fonts](https://github.com/google/fonts) 下载：`NotoSerifSC[wght].ttf`、`InstrumentSerif-Italic.ttf`、`JetBrainsMono[wght].ttf`，许可证在 `assets/fonts/`；缺哪个源文件就跳过用它生成的字体。

2. **简历 PDF 和分享图**：保持 `npm run dev` 运行，另开终端执行 `npm run export:assets`，会重新生成 `assets/resume.pdf` 和 `assets/img/social-preview.png`（首页首屏的截图）。

3. **房间截图**（`assets/img/kd/room-fallback.webp`，没有 WebGL 或禁用脚本时显示）：房间改动较大时重新截一张。

4. **图片**：新图片放进 `assets/img/` 前先去掉 EXIF 等元数据；游戏截图注意裁掉 UID。

升级 Three.js：`npm install --save-dev three@<版本>` 后运行 `npm run vendor`。

## 发布

推送 `main` 后，GitHub Actions（`.github/workflows/pages.yml`）先检查脚本、格式和依赖安全，再同步提问墙（`npm run wall`）、构建并对 `dist/` 跑浏览器测试，全部通过才发布到 GitHub Pages。提问墙的 issue 被关闭、重新打开、编辑、删除，或已关闭的提问下评论有变化时，也会自动重新发布。仓库的 Settings → Pages → Source 应设为 **GitHub Actions**。

内容来源见 [docs/SOURCES.md](docs/SOURCES.md)。
