# 架构与 IPC

## 从加号开始读

1. [首页](../src/renderer/src/App.tsx) 调用 window.desktop.counter.increment()。React 通过 useLive 先订阅事件再读取初值，避免较晚的首次查询覆盖新事件。
2. [Preload](../src/preload/index.ts) 用 contextBridge 暴露明确的方法，转发到 counter:increment。调用层返回 Promise。订阅返回只移除对应监听器的清理函数。
3. [主进程](../src/main/index.ts) 在应用启动时注册一套处理器，校验窗口、主 frame、来源和 [Zod 参数](../src/main/services/policy.ts)，调用 change，保存新计数、更新托盘并广播 counter:changed。
4. [共享契约](../src/shared/contracts.ts) 定义请求、返回类型与事件载荷。渲染层无法自行指定 IPC 通道。请求失败以安全错误码和中文提示返回。
5. 托盘调用同一个 change。工作进程通过父子消息发送进度，主进程只转发当前任务，忽略过期消息。启动时返回任务 ID，取消需提供同一个 ID。

## 章节实验对照表

运行 `pnpm dev`，打开两个窗口。A 和 B 分别代表主窗口和新建窗口。

| 文章章节 | 操作与观察 | 实现或验证入口 |
|---|---|---|
| 2、3 进程与状态 | A 加一后打开 B，B 立即显示最新值。退出应用再启动，核对计数是否保留 | [主进程](../src/main/index.ts)与 [useLive](../src/renderer/src/ui.ts) |
| 4.1 窗口安全 | 在开发者工具查看 `typeof window.require` 为 `undefined`。构建后运行 E2E，检查自定义协议下的页面和 CSP 报错 | [入口与资源校验](../src/main/services/policy.ts) |
| 4.2、4.3 通信 | 两个窗口都打开「IPC 通信」。A 点击「请求响应」，仅 A 显示回显。点击「广播计数 +1」，两端数字同时变化。展开「如何读懂下方的 IPC 记录？」。日志最新在前，先写入的广播在请求耗时下方 | [IPC 页面](../src/renderer/src/pages/IPC.tsx) |
| 4.3 参数校验 | 点击「验证参数上限」，4096 个字符可回显，4097 个字符触发 INVALID。在下方筛选 warn，核对日志只记录拒绝的通道 | [输入规则](../src/main/services/policy.ts) |
| 5.1 生命周期 | 启用托盘驻留，依次关闭 B 和 A，再从托盘显示 A。在「运行日志」筛选「窗口 #」，按窗口编号从下往上读。B 从 close 到 closed，A 拦截 close 并隐藏，恢复后编号不变 | [窗口和托盘](../src/main/index.ts) |
| 5.2 文件 | 通过首页「打开文件」预览 UTF-8 文本，试选超过 2 MiB 的文本，观察错误提示 | [读取实现](../src/main/services/system.ts)与[临时文件测试](../tests/e2e/file-preview.ts) |
| 5.3 工作进程 | A 启动任务，B 取消。再模拟异常，观察两端状态，重新启动至完成 | [任务服务](../src/main/services/task.ts) |
| 6 构建与更新 | 执行 `pnpm build` 和 `pnpm size:check`。开发版关闭更新，双版本测试包可验证下载 | [本地升级演练](../README.md)与[平台验收清单](verification.md) |

第 2 章的事件循环融合属于 Electron 内部机制。原生扩展和 AI Agent 仅用于说明技术选型，示例不需要额外的原生工具链或模型凭据。

## 构建边界

[多入口配置](../electron.vite.config.ts) 将主进程和 Worker 输出为相邻的 ESM 文件，沙箱 Preload 独立生成 index.cjs。主进程依赖 electron-store、electron-log、electron-updater 和 zod 由 builder 收集。React、Ant Design 和图标由 Vite 打包，声明在开发依赖，避免再把完整模块复制进 ASAR。

首页直接加载，其余页面通过 React.lazy 拆分。ESM 具名导入让 Vite 删除未用的代码。动态分块影响首屏，所有页面依然会随安装包发布。报告中 modules 为 Rollup 渲染长度，gzip 字节数按真实输出文件统计，不能把模块长度直接相加当作压缩后大小。

生产页面只从 app://desktop/ 加载受控资源，脚本限同源，样式标签带每份文档独立的 nonce，布局允许 style 属性。构建时补齐 rc-util 在 ConfigProvider 外创建的临时样式标签的 nonce。升级 Ant Design 或 rc-util 后重跑 E2E，检查控制台 CSP 拒绝信息。沙箱不开放文件系统或通用系统命令。日志保留 250 条内存记录及最多五份 5 MiB 左右的文件。

## 常见问题

- 关窗后依旧运行，检查“设置 → 关闭主窗口时隐藏至托盘”。
- 提示无法注册快捷键，退出其他实例或关闭其他应用的冲突快捷键。
- 开发时页面空白，先检查 out/preload/index.cjs 是否存在及控制台 CSP 错误。不要关闭 sandbox 来绕过问题。
- Windows 通知依赖开始菜单快捷方式和应用身份，在安装版上核对。macOS 需允许系统通知。
- 测试更新失败，检查服务是否使用 --next、端口是否被占用、清单名及架构是否相同。下载失败后可重试，差分由更新器按条件决定。
- 配置归档保存在对应 userData 下的 config.json.previous。升级前一份配置会在版本变化时保留。恢复时先退出应用，备份当前配置，再恢复兼容版本的数据。

## 延伸阅读

[Electron 安全指南](https://www.electronjs.org/docs/latest/tutorial/security) · [electron-vite 依赖处理](https://electron-vite.org/guide/dependency-handling) · [Ant Design 按需引入](https://ant.design/docs/react/getting-started/) · [Cherry Studio](https://github.com/CherryHQ/cherry-studio) · [VS Code](https://github.com/microsoft/vscode)
