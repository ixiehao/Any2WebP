# Any2WebP 官网

使用 GitHub Pages 发布三种语言的静态页面。英文在根路径，简体中文在 `zh/`，日语在 `ja/`。[Any2WebP 官网](https://ixiehao.github.io/Any2WebP/)

```sh
rustup target add wasm32-unknown-unknown
./Scripts/verify-website.sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist/website
```

官网验证脚本与 GitHub Pages CI 共用，依次检查版本元数据、测试浏览器转换器、编译 WASM、生成及验证静态页面。可通过第一个参数指定输出目录，默认是 `dist/website`。

纯官网和文档改动由 Verify 的轻量维护检查及适用的 Website CI 验证。Website 工作流执行浏览器转换器、完整静态页面和许可文件检查，并在 main 分支发布 GitHub Pages。改变桌面相关共享文件时，Verify 同时运行完整 Apple Silicon 回归。工作流范围与监控工具见[开发文档](../docs/DEVELOPMENT.md#ci-工具)。

`content.mjs` 保存三语文案，构建脚本复用项目截图、图标、测试动图和许可文件。Mac 正式版按钮通过 GitHub `releases/download/vX.Y.Z/` 直接获取附件，三个语言的 `download/` 路径指向 Apple 芯片版 DMG。Intel 版 DMG 在首屏和安装区提供独立按钮，两种架构各自带 SHA-256 链接。Windows x64 预览版按钮直连对应的预发布附件，安装说明和 SHA-256 链接放在首页的 `#windows-preview`。公开下载版本保存在 `releases.mjs` 中，详见[版本元数据工具](../docs/RELEASING.md#版本元数据工具)。

## 搜索入口

首页提供 Mac 正式版与 Windows x64 预览版，介绍本机批量转换、JPG／PNG／GIF 转 WebP 与视频转动图。四篇三语教程按 Mac 版操作编写，涵盖 GIF 转无损 WebP、按目标体积压缩 WebP、视频片段转动图和系列图片合成动图。操作步骤和适用边界由 `guides.mjs` 维护。首页、教程和语言切换均用静态链接。

搜索页有独立标题、描述和 canonical，语言版本互相声明 `hreflang`，英文为默认。首页以 `SoftwareApplication` 与 `WebSite` 描述免费应用、归属、兼容性、截图和下载入口；三语教程以 `BreadcrumbList` 和 `HowTo` 描述与可见步骤一致的教程结构。页面显式声明 `twitter:title`、`twitter:description`、`theme-color` 和分享卡。Sitemap 收录首页与教程的全部规范网址并附可证实的 `lastmod` 构建日期，下载跳转页标记为 `noindex`；`llms.txt` 汇总三语规范入口、在线转换范围和权威源码链接。域名根目录的 robots.txt 由 [个人主页仓库](https://github.com/ixiehao/ixiehao.github.io) 指向项目 Sitemap。构建后运行 `website/verify.mjs` 核对上述入口。

## 在线转换

首屏以 Mac 版下载为主入口，另设 Windows x64 预览版下载。在线体验独占一栏，位于 Mac 版功能介绍之后，可一次将一张 JPG、静态 PNG 或 GIF 转为 WebP。浏览器把文件交给独立 Worker，使用 WebAssembly 转换，站点只提供程序资源。每个文件最多 16 MB、12.5 百万像素和 8192 px 长边。GIF 最多 240 帧且累计画布不超过 2400 万像素，支持透明度、帧延时与循环。转换保留解码后的画面，有限循环次数最多为 WebP 可表示的 65,535 次。

`converter/Cargo.lock` 锁定浏览器转换器依赖。构建时发布 WebAssembly 和依赖许可证，可在 `ONLINE-CONVERTER-NOTICES.txt` 和 `RUST-STANDARD-LIBRARY-COPYRIGHT.html` 查阅。使用 `cargo test --manifest-path website/converter/Cargo.toml --locked` 验证编解码。

## 图片和下载素材

| 素材 | 位置与用途 |
| --- | --- |
| 首页与 README 截图 | `assets/display/workspace-{en,zh,ja}-{800,1440}.webp`。使用 2480 × 1550 的[原始界面截图](../docs/assets/)导出无损 WebP。首页按宽度和像素密度选图，README 用 1440 × 900 图按 720 px 展示。GIF 转换教程也复用这组文件。 |
| 其余教程截图 | `assets/display/` 提供 800 × 502 和 1520 × 954 的无损 WebP。页面按需加载，点击仍可打开 `assets/tutorials/` 下对应语言的 2480 × 1556 原尺寸图。 |
| 网站图标与旧地址 | 正式图标导出的 72 × 72 PNG 用于页眉和 favicon。原图标、原截图 PNG、旧首帧和播放帧图继续随站点发布，供已有公开链接和缓存页面使用。 |
| 分享卡 | `assets/social/any2webp-{en,zh,ja}.png`。1200 × 630 的 sRGB PNG，使用正式图标、对应语言的界面和简介。首页与教程按语种共用，Open Graph 和 X 使用同一绝对 HTTPS 地址。 |
| 动图播放 | `assets/display/hummingbird-poster.webp` 是 320 × 224 的无损首帧，供官网和三个 README 共用。官网滚动到对照区时加载 8 列的 320 × 224 无损播放帧图，可同步暂停和继续。开启「减少动态效果」时点播放才加载帧图。 |
| 原始对照文件 | [青羽蜂鸟 GIF](../docs/assets/hummingbird-loop.gif) · [无损 WebP](../docs/assets/hummingbird-loop.webp)。480 × 336，60 帧，3 秒无限循环，有透明背景。GIF 1,083,393 字节，WebP 748,866 字节，体积减小 30.9%。页面的体积按这两个文件计算，并提供直接链接。 |

教程截图来自隔离的 WebKit 测试窗口，使用发布版软件界面、编解码程序和青羽蜂鸟示例及其衍生素材。截图的替代文本和说明由 `guide-screens.mjs` 维护。调整截图时，用 `cwebp -lossless -z 9 -resize 宽度 0` 从原图导出显示图，在手机和高像素密度桌面检查细字，保留公开的全尺寸教程链接。分享卡从同一批公开素材排版，导出 PNG 后保留 sRGB 配置并无损压缩。

原始 GIF 与 WebP 的可见像素、透明度与帧延时逐帧相同。播放帧图从原始 WebP 成品取帧，等比缩小显示；README 展示同一首帧，按格式名打开两份原始文件。更新样例时同步核对三语 README、每帧延时、循环、首帧和播放帧图的对应关系。
