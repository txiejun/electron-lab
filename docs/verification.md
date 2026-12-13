# 测试记录与验收清单

本机使用 Apple Silicon、Node 22.23.5、pnpm 10.33.4、Electron 45.7.0。下列数据来自本地测试包，正式签名后大小会有变化。

## 已验证

- 从空的依赖目录执行 `pnpm install --frozen-lockfile` 成功。开发模式创建窗口并调用 system:info 和 counter:get。
- ESLint、TypeScript 和 9 个 Vitest 单元测试通过。包括来源和路径限制、参数拒绝、托盘退出条件、更新并发和重试、版本及架构隔离、文件损坏、缺少 blockmap、模拟 CDN 回读失败时恢复清单。
- Playwright 启动真实 Electron，覆盖沙箱、跨窗口计数、IPC、任务取消及异常恢复、任务完成、主题变化、更新页和关窗驻留，检查页面错误及 CSP 报错。
- 三种架构均构建 1.0.0 和 1.0.1，验证更新清单、版本、架构、文件大小、SHA-512 和必要的差分文件。
- Apple Silicon 验证打包后的 Preload 和 Worker。挂载 DMG 后将应用复制至独立测试目录，卸载镜像并启动验证。1.0.0 的更新器通过本地 HTTP 检查、下载 1.0.1 并弹出安装确认，选择稍后安装。
- 工作流成功解析为 YAML。缺少发布标签时，正式构建和发布入口拒绝执行。

## pnpm 迁移复测

导入锁文件后，34 个直接依赖的版本全部保持一致。使用 pnpm 10.33.4 在空目录中安装并构建 Windows x64、macOS arm64 和 macOS x64 的 1.0.0 测试包，三个目标均通过清单和体积校验。Apple Silicon 包通过本地更新源下载了已有的 1.0.1，选择稍后安装。迁移前的安装包保留不变，下面的表格是原始基线。

## 1.0.0 体积

| 项目 | 实测 | 目标 |
|---|---:|---:|
| 首页 JS gzip | 208,858 B | ≤ 500 KiB |
| 全部渲染 JS gzip | 283,371 B | ≤ 1.2 MiB |
| 自定义静态资源与构建图标 | 824,021 B | ≤ 2 MiB |
| 主进程及 Worker | 12,858 B | 跟踪 |
| Preload | 1,239 B | 跟踪 |
| 应用归档 app.asar | 8.79 MiB | 跟踪 |
| 重复 React、Ant Design 运行时目录 | 0 | 0 |
| Windows x64 EXE | 117.43 MiB | 跟踪 |
| Apple Silicon DMG / ZIP | 116.30 / 112.58 MiB | 跟踪 |
| Intel Mac DMG / ZIP | 123.24 / 119.49 MiB | 跟踪 |

运行 `pnpm run analyze` 查看 reports/bundle.html、modules.json 和 size.json。首次测试包基线保存在 config/size-baseline.json，CI 对同平台同类型超过 10% 的增长报错。更新基线前复查依赖增量、Electron 版本和签名差异，确认后用报告 packages 的 key 和 bytes 更新对应值。首次正式上线时替换本地测试基线。检查安装包重复依赖前需先执行打包。

## 正式发布前仍需验证

- 在真实 Windows x64 环境执行 NSIS 新装、快捷方式、通知、托盘、升级、卸载和重装。检查程序、开始菜单及桌面快捷方式的增删和用户设置保留策略。
- 在 Intel Mac 和 Apple Silicon 分别检验 Developer ID、公证票据、首次打开、由旧版选择立即重启安装、新版本号及配置保留。确认升级不会被关闭到托盘拦截。
- 测试重复启动、系统退出、托盘菜单、全局快捷键被占用、系统通知授权、断网、错误的签名和更新源、多个显示器切换等系统相关场景。
- 在受保护的 GitHub 环境中验证 Windows 硬件签名、Apple 公证、OIDC、OSS/CDN 上传、Range、灰度和清单恢复。保留发布审批、校验与下载日志。当前没有对外上传或签发正式版本。
