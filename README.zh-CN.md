# Electron Lab

[English](README.md) | **简体中文**

用一个多窗口共享计数器学习 Electron 的进程通信、桌面功能和自动更新。七个页面均可在本机运行，无需账号或业务服务器。

## 快速启动

准备 Node.js 22.12+ 和 pnpm 10.33.4，版本要求见 [package.json](package.json)。使用 Node.js 22 自带的 Corepack 时，可先执行 `corepack enable pnpm`。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

首次安装会下载 Electron。日常开发只需 `pnpm dev`，依赖或锁文件变化后重新安装。React 页面支持热更新，按 Ctrl+C 停止开发服务。

## 先试三个操作

1. **多窗口同步**。首页点击加号，再新建窗口。从托盘选择「计数 +1」，观察两个窗口的数字。
2. **IPC 通信**。两个窗口都进入「IPC 通信」。在一个窗口依次点击「请求响应」和「广播计数 +1」，比较两端的回显和计数。展开「如何读懂下方的 IPC 记录？」查看原因。
3. **窗口生命周期**。依次关闭新窗口和主窗口。默认主窗口驻留托盘，按 Cmd / Ctrl + Shift + H 恢复。在「运行日志」筛选「窗口 #」，对照隐藏和销毁事件。从托盘选择「退出应用」可完全退出。

文件预览、后台任务和安全校验见[章节实验对照表](docs/architecture.zh-CN.md#章节实验对照表)。通知或快捷键异常时查看[常见问题](docs/architecture.zh-CN.md#常见问题)。

## 常用命令

| 命令 | 用途 |
|---|---|
| `pnpm lint`、`pnpm typecheck` | 检查代码规范和类型 |
| `pnpm test`、`pnpm test:e2e` | 运行单元测试、构建并测试真实窗口 |
| `pnpm build`、`pnpm size:check` | 生成 `out/` 产物，再检查体积和重复依赖 |
| `pnpm analyze` | 重新构建并生成体积报告 |

终端输出可保存在 [logs/](logs/)，例如 `pnpm build >> logs/build.log 2>&1`。应用日志从「运行日志 → 打开日志目录」查看。

## 本地升级演练

开发版关闭更新。先退出 Electron Lab Test，测试会重置测试版的计数和主题。按本机平台选择一条命令构建旧版。

| Apple Silicon | Intel Mac | Windows x64 |
|---|---|---|
| `pnpm build:mac:arm64` | `pnpm build:mac:x64` | `pnpm build:win` |

再生成下一补丁版本，校验两个版本并测试下载。源码版本保持不变。

```sh
pnpm build:next
pnpm release:verify
pnpm release:verify --next
pnpm test:packaged --next
```

测试临时启动 `127.0.0.1:8787` 更新源，下载后选择「稍后安装」并关闭服务。实际安装和重启需另行验收。手动演练时，将最后一条换成 `pnpm update:server --next`，启动 `release/test/` 下的旧版并进入「自动更新」。测试包仅供本机使用。

## GitHub 下载

在 [Releases](https://github.com/txiejun/electron-lab/releases) 下载独立安装包。维护者可在 **Actions → GitHub Release** 预览版本号和更新日志。签名限制、正式发布及重试步骤见 [发布手册](docs/release.zh-CN.md#github-releases)。

## 项目文档

- [架构与实验](docs/architecture.zh-CN.md) · 进程边界、源码入口和故障排查
- [测试与验收](docs/verification.zh-CN.md) · 自动化覆盖、体积限制和平台验收
- [发布手册](docs/release.zh-CN.md) · 签名、公证、更新源和灰度恢复
