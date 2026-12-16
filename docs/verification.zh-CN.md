# 测试与验收

[English](verification.md) | **简体中文**

## 自动化覆盖

| 检查 | 验证范围 |
|---|---|
| `pnpm test` | [单元测试](../tests/unit/)覆盖来源、路径、参数、托盘退出条件、更新重试、清单校验和 CDN 回读失败后的恢复 |
| `pnpm test:e2e` | [真实窗口测试](../tests/e2e/desktop.spec.ts)覆盖页面与 CSP 报错、回显范围、跨窗口计数、任务取消与异常恢复、主题、关窗驻留和辅助窗口销毁 |
| 文件预览（随 E2E 执行） | [模拟文件选择框](../tests/e2e/file-preview.ts)，实际读取文件，检查 2 MiB 边界、编码、扩展名、取消选择和日志隐私 |
| [双版本测试](../README.zh-CN.md#本地升级演练) | 使用本地更新源验证检查、下载和安装提示。自动选择「稍后安装」 |

## 构建体积

执行 `pnpm build` 后运行 `pnpm size:check`。[检查脚本](../scripts/size-report.ts)限制首页 JS gzip ≤ 500 KiB、全部渲染 JS gzip ≤ 1.2 MiB、静态资源与图标 ≤ 2 MiB。检查安装包内重复依赖前需先打包。

运行 `pnpm analyze` 在 `reports/` 查看 `bundle.html`、`modules.json` 和 `size.json`。同平台同类型产物较[体积基线](../config/size-baseline.json)增长超过 10% 时检查失败。首次正式发布时按报告中的包名和字节数更新基线，先核对依赖、Electron 版本及签名变化。

## 已完成的本地演练

1.0.0 和 1.0.1 已构建 macOS arm64、macOS x64 和 Windows x64 测试包，并校验清单、架构、大小、SHA-512 和差分文件。在 Apple Silicon 上从 DMG 复制应用，卸载镜像后启动，验证 Preload、工作进程和从 1.0.0 下载 1.0.1 的流程。实际安装仍待验证。

## 正式发布前仍需验证

- 在真实 Windows x64 环境执行 NSIS 新装、快捷方式、通知、托盘、升级、卸载和重装。检查程序、开始菜单及桌面快捷方式的增删和用户设置保留策略。
- 在 Intel Mac 和 Apple Silicon 分别检验 Developer ID、公证票据、首次打开、由旧版选择立即重启安装、新版本号及配置保留。确认升级不会被关闭到托盘拦截。
- 测试重复启动、系统退出、托盘菜单、全局快捷键被占用、系统通知授权、断网、错误的签名和更新源、多个显示器切换等系统相关场景。
- 在受保护的 GitHub 环境中验证 Windows 硬件签名、Apple 公证、OIDC、OSS/CDN 上传、Range、灰度和清单恢复。保留发布审批、校验与下载日志。当前没有对外上传或签发正式版本。
