# Any2WebP 打包与 GitHub Releases

公开发布源为 [ixiehao/Any2WebP Releases](https://github.com/ixiehao/Any2WebP/releases)。应用通过同仓的 `releases/latest` 查询正式版本，版本标签使用 `vX.Y.Z`。发布页是查看说明和下载的入口。

## 首次公开源码

1. 检查拟提交文件。源码、公开文档、自制示例和必要的图标可以提交。仅本机使用的设计稿、试用包、归档、缓存和签名材料应留在 Git 之外。
2. 从干净源码副本运行 `./Scripts/verify.sh`，生成并检查包含许可证的本地应用。确认 README 的三个语言版本、[MIT 许可证](../LICENSE)、[第三方声明](../NOTICE.md)、[隐私说明](../PRIVACY.md)和 [反馈模板](../.github/ISSUE_TEMPLATE/) 与项目实际状态一致。
3. 获得公开源码授权后，在 `ixiehao/Any2WebP` 建立 GitHub 仓库并推送已审阅的初始提交。等待 `Verify` 工作流通过后将其设为默认分支必需检查，并启用 [GitHub 私密漏洞报告](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)。检查匿名访问是否看得到三语 README、许可证和反馈表单。
4. 公开源码和公开安装包可分开进行。公开 DMG 按下文选择签名方式，并在发布说明中标注实际签名和公证状态。

## 本机试用

在 Apple Silicon 或 Intel Mac 上按[构建说明](DEVELOPMENT.md)配置工具链；编解码静态库需与构建机架构和最低系统版本匹配（见开发文档的 `ANY2WEBP_WEBP_PREFIX`、`ANY2WEBP_GIFLIB_PREFIX`）。Apple Silicon 主机也可按开发文档的交叉构建入口产出 Intel 包。用 Python 3.11 或更新版本创建项目中的打包环境，脚本会校验 DMG 工具的固定版本。已有匹配环境时，可用 `ANY2WEBP_DMG_PYTHON` 指向它的 Python 解释器。

```sh
python3 -m venv dist/.dmg-tools
dist/.dmg-tools/bin/python3 -m pip install -r Scripts/dmg-requirements.txt
./Scripts/prepare-release.sh --preview
```

脚本生成 `dist/releases/vX.Y.Z-<arch>-preview/Any2WebP-X.Y.Z-Mac-AppleSilicon-preview.dmg`（Intel 为 `Mac-Intel`）和同名 `.sha256` 文件，`<arch>` 为 `arm64` 或 `x86_64`。试用包使用 ad-hoc 签名。打开 DMG 后，Finder 安装窗口显示应用图标、按包架构标注的副标题（Apple Silicon 或 Intel）、应用程序入口和三语拖拽说明。打包后会挂载最终镜像并检查窗口设置、位置、背景引用、`Applications` 链接和签名。视频组件可在应用中通过「帮助 → 检查依赖…」检查和安装。

## 准备公开版

1. 在 Any2WebP 的独立 Git 仓库中完成评审和合并。确认 `origin` 指向官方仓库，工作区干净，Cargo、Tauri、应用顶栏与关于窗口使用同一版本。运行[构建与回归](DEVELOPMENT.md)中的检查。
2. 使用批准的签名方式构建。正式 Mac 版使用 Developer ID Application 签名和 Apple 公证。证书及公证凭据存放于钥匙串，通过对应环境变量指定。ad-hoc 仅用于明确标注未公证的试用或预览。

   ```sh
   export ANY2WEBP_SIGN_IDENTITY='Developer ID Application: 团队名 (TEAMID)'
   export ANY2WEBP_NOTARY_PROFILE='your-notary-profile'
   ANY2WEBP_ARCH=arm64 ANY2WEBP_WEBP_PREFIX=/path/to/arm64-deps ANY2WEBP_GIFLIB_PREFIX=/path/to/arm64-deps ./Scripts/prepare-release.sh --stable
   ANY2WEBP_ARCH=x86_64 ANY2WEBP_WEBP_PREFIX=/path/to/x86_64-deps ANY2WEBP_GIFLIB_PREFIX=/path/to/x86_64-deps ./Scripts/prepare-release.sh --stable
   ```

3. 公证流程预检签名身份及钥匙串配置，提交前将签名候选及 SHA-256 存入 `dist/releases/notary-evidence/vX.Y.Z-<arch>/`（可通过 `ANY2WEBP_NOTARY_EVIDENCE_DIR` 指定），记录提交 ID、状态及官方日志。网络异常时按原提交 ID 查询，并保留原候选继续附票和验包。核对 `dist/releases/vX.Y.Z-<arch>-Notarized/` 中的 DMG、SHA-256 和构建来源。脚本验证包内签名、镜像、标识、版本、预期架构（`arm64` 对应 Apple Silicon，`x86_64` 对应 Intel）、最低 macOS 版本和许可文件，公证流程另外验证票据和 Gatekeeper。用镜像中拖出的副本实测启动，导入 [测试动图](../engine/samples/planet.gif) 验证 WebP 和 GIF 导出与成品解码，并核对菜单及顶栏在三种语言下的状态。首次以某个最低系统版本发布或降低最低系统版本时，在对应 macOS 版本的实机或虚拟机重复启动与一次转换，不只依赖构建机。

## 发布到 GitHub

1. 得到本次公开发布授权后，确认受保护默认分支上的提交、构建来源和 Git tree 一致，在该提交创建 `vX.Y.Z` 标记。标记与已公开产物保留原版本，修复使用新版本。
2. 在官方仓库创建 Release 草稿，使用该标签，附上 DMG 和对应的 `.dmg.sha256`。Apple 芯片与 Intel 两种架构的产物放在同一个 Release 中，文件名分别带 `-Mac-AppleSilicon-Notarized` 和 `-Mac-Intel-Notarized` 后缀，各自附校验文件。从 [CHANGELOG.md](../CHANGELOG.md) 提取英语、简体中文和日语变更说明，写明适用架构（Apple Silicon 或 Intel）、最低 macOS 版本、视频依赖和签名状态。预览包同样从匹配标签的干净源码构建，并保留文件名中的 `-preview`。
3. 核对草稿后公开发布。公开版设为 Latest，匿名访问 `releases/latest` 确认跳转到新标签，并用较旧的 Any2WebP 实测「检查更新」。预览版标记为 Pre-release。从公开地址重新下载 DMG 和校验文件，用 `shasum -a 256 -c` 验算并与本地产物比对。同步验证三语官网的 DMG 和校验文件直链。[GitHub Releases 文档](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

## 版本元数据工具

`Scripts/release-metadata.py` 是本地文件工具，使用 Python 3.9 或更新版本，无需网络。以下命令中的 `X.Y.Z` 代表实际版本号。

| 命令 | 作用 |
| --- | --- |
| `python3 Scripts/release-metadata.py check` | 只读检查 Cargo、Cargo.lock、Tauri 的版本一致性及三语 README 的 Apple 芯片、Intel 下载链接。 |
| `python3 Scripts/release-metadata.py app X.Y.Z` | 同步桌面构建版本。 |
| `python3 Scripts/release-metadata.py downloads --mac X.Y.Z` | 更新已公开的双架构公证版下载引用，同步三语 README。 |
| `python3 Scripts/release-metadata.py downloads --windows X.Y.Z` | 更新 Windows x64 预览版下载引用。 |

桌面构建版本和公开下载版本各自维护，便于先构建、公证，再于附件公开后更新下载引用。工具仅修改本地版本字段和下载链接，发布说明、签名、公证、Git 标记及 GitHub 发布仍按上述流程操作。
