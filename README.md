# Electron Lab

**从原理到上线的 Electron 桌面应用实战**

用一个可在多个窗口和托盘中同步的计数器，学习 Electron 的进程通信、系统能力和发布流程。七个页面均在本机运行，无需模型、账号或业务服务器。

## 日常开发

依赖已安装后，在项目根目录运行以下命令即可启动。日常修改代码无需重新安装依赖。

```sh
pnpm dev
```

修改 React 页面后，保存即可看到热更新。要停止开发服务，在终端按 Ctrl+C。

需要保留安装、构建或测试的终端输出时，统一写入 [logs/](logs/)，例如 `pnpm build >> logs/build.log 2>&1`。Git 会忽略这些日志。应用运行日志可从「运行日志 → 打开日志目录」查看。

### 首次安装与依赖变更

使用 Node.js 22.12+ 和 pnpm 10.33.4。项目通过 package.json 的 packageManager 固定 pnpm 版本。使用 Node.js 22 自带的 Corepack 时，可先执行 `corepack enable pnpm`。

- **首次克隆或解压源码**：在项目根目录执行 `pnpm install --frozen-lockfile`，安装完成后执行 `pnpm dev`。首次安装需要下载 Electron。
- **拉取了新的依赖或锁文件**：执行 `pnpm install --frozen-lockfile` 同步依赖。
- **新增依赖**：使用 `pnpm add 包名`，开发工具使用 `pnpm add -D 包名`。将 `package.json` 和 `pnpm-lock.yaml` 一起提交。

### 体验桌面功能

点击首页加号，然后新建窗口。打开系统托盘选择“计数 +1”，观察两个窗口。打开“IPC 通信”发送一段文本，再查看日志。后台任务在独立进程执行，可以取消、模拟异常或跨窗口查看进度。文件预览只接受手动选择的 2 MiB 以内 UTF-8 文本。

**macOS 系统通知**

点击首页「发送通知」，或在「桌面功能 → 剪贴板与通知」输入自定义内容。首次发送时允许 Electron Lab Dev 发送通知。点击系统通知可恢复主窗口。

- `pnpm dev` 在 Mac 上自动为当前 Electron 版本和架构创建本地签名副本，缓存在 `.cache/dev-*/`，不修改 pnpm 依赖或正式发布签名。
- 如果只在通知中心看到消息，在「系统设置 → 通知 → Electron Lab Dev」中允许通知并开启横幅，检查当前专注模式是否允许该应用。开发版和安装版分别授权。
- 日志中的「系统已接收通知」只说明系统接收了请求，是否弹出横幅由 macOS 决定。

**窗口操作**

- 默认关闭主窗口后驻留托盘，关闭第二窗口会销毁它。按 Cmd / Ctrl + Shift + H 唤起主窗口。开发版和测试版同时运行时只有一个能注册相同快捷键。
- 从托盘选择“退出应用”即可完全退出。设置中可关闭托盘驻留和快捷键，切换明暗主题及紧凑控件。
- “开发环境不连接更新源”属于预期行为。使用下面的本地测试包检查更新。

**本地升级演练**

先退出 Electron Lab Test，避免单实例锁干扰。在目标平台选择一条命令构建第一个版本。

| 系统 | 命令 |
|---|---|
| Apple Silicon | `pnpm run build:mac:arm64` |
| Intel Mac | `pnpm run build:mac:x64` |
| Windows x64 | `pnpm run build:win` |

接下来在本机执行下列命令。默认按本机架构生成下一个补丁版本，包内版本递增，源码版本不变。

```sh
pnpm run build:next
pnpm run release:verify
pnpm run release:verify --next
pnpm run test:packaged --next
```

最后一条命令会在 127.0.0.1:8787 临时启动更新源，运行真实窗口测试、下载更新、选择稍后安装并关停服务。测试会重置 **Test** 配置中的计数和主题，请先退出测试版。手工演练可改用 `pnpm run update:server --next`，自行启动 release/test 下的旧版。在更新页下载完成后选择稍后安装。服务不加 --next 时仅返回旧版。macOS 本地包为 ad hoc 签名，Windows 测试包无可信签名，仅供受控本机演练。

**常用命令**

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 启动本地开发服务和 Electron 窗口 |
| `pnpm run lint` / `pnpm run typecheck` | 检查代码规范和类型 |
| `pnpm test` | 服务、参数、清单及发布恢复单元测试 |
| `pnpm run test:e2e` | 构建后通过 Playwright 启动真实 Electron 窗口 |
| `pnpm run build` | 生成 out 下的主进程、工作进程、预加载脚本和 UI |
| `pnpm run build:unpack` | 重新生成本架构的未封装目录，会替换同一测试输出目录 |
| `pnpm run analyze` | 重新构建并生成 reports/bundle.html 和报告 |
| `pnpm run size:report` / `pnpm run size:check` | 汇总现有构建，后一命令检查体积及重复依赖 |
| `pnpm run icons` | 从矢量图形生成图标，ICNS 需在 Mac 上生成 |
| `pnpm run format` | 格式化项目源文件 |

**阅读路径**

第一次接触 Electron，可以按[章节实验对照表](docs/architecture.md#章节实验对照表)操作，追踪一次点击如何同步到多个窗口。

1. [架构与 IPC](docs/architecture.md) 介绍如何从一次点击追踪到所有窗口。
2. [打包和正式上线手册](docs/release.md) 介绍签名、OSS、GitHub Actions、灰度和恢复。
3. [测试记录与验收清单](docs/verification.md) 区分本机已测项目和正式环境待验证项。
4. [Git 工作流（英文）](docs/engineering/git-workflow.md) 说明分支命名、提交格式、合并检查和发布授权。

独立项目只包含桌面功能，未加入模型、数据库或业务后端。
