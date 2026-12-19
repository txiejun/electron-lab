# 架构与 IPC

[English](architecture.md) | **简体中文**

[查看多进程架构图](images/electron-architecture.png)

## 主进程启动顺序

从 [main()](../src/main/index.ts) 按顺序阅读八个阶段。在运行日志中筛选 `[启动]`，查看各阶段、主进程初始化完成和主窗口页面首次加载完成的时间。毫秒数从进入 main() 开始累计。

1. [设置应用身份和用户目录](../src/main/profile.ts)，声明协议特权，获取单实例锁后建立窗口广播并启动日志记录。
2. 等待 Electron 就绪，再[注册资源处理器和权限策略](../src/main/protocol.ts)。
3. [恢复配置](../src/main/services/store.ts)并记录版本变化。
4. 初始化[退出状态](../src/main/lifecycle.ts)，连接[后台任务和更新服务](../src/main/background.ts)。
5. 准备窗口操作、[偏好设置](../src/main/services/preferences.ts)和[计数服务](../src/main/services/counter.ts)。
6. 注册 [IPC 请求处理器](../src/main/handlers.ts)，创建托盘并显示已保存的计数。
7. 应用主题和快捷键，打开主窗口。打包应用在页面首次加载完成后启动更新检查定时器。
8. 绑定应用唤醒、系统关机和退出清理事件。

## 从加号开始读

1. [首页](../src/renderer/src/pages/Home.tsx) 调用 window.desktop.counter.increment()。React 通过 useLive 先订阅事件再读取初值，避免较晚的首次查询覆盖新事件。
2. [Preload](../src/preload/index.ts) 用 contextBridge 暴露明确的方法，转发到 counter:increment。调用层返回 Promise。订阅返回只移除对应监听器的清理函数。
3. [主进程](../src/main/index.ts) 在应用启动时注册一套处理器，[IPC 校验逻辑](../src/main/ipc.ts)检查窗口、主 frame、来源和 [Zod 参数](../src/main/services/policy.ts)。计数处理器调用 change，保存新计数、更新托盘并广播 counter:changed。
4. [共享契约](../src/shared/contracts.ts) 定义请求、返回类型与事件载荷。渲染层无法自行指定 IPC 通道。请求失败以安全错误码和中文提示返回。
5. 托盘调用同一个 change。工作进程通过父子消息发送进度，主进程只转发当前任务，忽略过期消息。启动时返回任务 ID，取消需提供同一个 ID。

## 章节实验对照表

运行 `pnpm dev`，各实验可独立操作，A 代表主窗口，B 代表从首页新建的窗口。

| 文章章节 | 操作与观察 | 实现或验证入口 |
|---|---|---|
| 2、3 进程与状态 | A 加一后打开 B，B 立即显示最新值。退出应用再启动，核对计数是否保留 | [主进程](../src/main/index.ts)与 [useLive](../src/renderer/src/ui.ts) |
| 4.1 窗口安全 | 在开发者工具查看 `typeof window.require` 为 `undefined`。构建后运行 E2E，检查自定义协议下的页面和 CSP 报错 | [入口与资源校验](../src/main/services/policy.ts) |
| 4.2、4.3 通信 | 两个窗口都打开「IPC 通信」。A 点击「请求响应」，仅 A 显示回显。点击「广播计数 +1」，两端数字同时变化。展开「如何读懂下方的 IPC 记录？」。日志最新在前，先写入的广播在请求耗时下方 | [IPC 页面](../src/renderer/src/pages/IPC.tsx) |
| 4.3 参数校验 | 点击「验证参数上限」，4096 个字符可回显，4097 个字符触发 INVALID。在下方筛选 warn，核对日志只记录拒绝的通道 | [输入规则](../src/main/services/policy.ts) |
| 5.1 生命周期 | 启用托盘驻留，依次关闭 B 和 A，再从托盘显示 A。在「运行日志」筛选「窗口 #」，按窗口编号从下往上读。B 从 close 到 closed，A 拦截 close 并隐藏，恢复后编号不变 | [窗口](../src/main/windows.ts)和[托盘](../src/main/tray.ts) |
| 5.2 文件 | 通过首页「打开文件」预览 UTF-8 文本，试选超过 2 MiB 的文本，观察错误提示 | [读取实现](../src/main/services/system.ts)与[临时文件测试](../tests/e2e/file-preview.ts) |
| 5.3 工作进程 | 在「后台任务」中，A 启动任务，B 取消。再模拟异常，观察两端状态，重新启动至完成 | [任务服务](../src/main/services/task.ts) |
| 6 构建与更新 | 执行 `pnpm build` 和 `pnpm size:check`。开发版关闭更新，双版本测试包可验证下载 | [本地升级演练](../README.zh-CN.md#本地升级演练)与[平台验收清单](verification.zh-CN.md) |

## 构建边界

[多入口配置](../electron.vite.config.ts) 将主进程和 Worker 输出为相邻的 ESM 文件，沙箱 Preload 独立生成 index.cjs。主进程依赖 electron-store、electron-log、electron-updater 和 zod 由 builder 收集。React、Ant Design 和图标由 Vite 打包，声明在开发依赖，避免再把完整模块复制进 ASAR。

首页直接加载，其余页面通过 React.lazy 拆分。ESM 具名导入让 Vite 删除未用的代码。动态分块影响首屏，所有页面依然会随安装包发布。报告中 modules 为 Rollup 渲染长度，gzip 字节数按真实输出文件统计，不能把模块长度直接相加当作压缩后大小。

生产页面只从 app://desktop/ 加载受控资源，脚本限同源，样式标签带每份文档独立的 nonce，布局允许 style 属性。构建时补齐 rc-util 在 ConfigProvider 外创建的临时样式标签的 nonce。升级 Ant Design 或 rc-util 后重跑 E2E，检查控制台 CSP 拒绝信息。沙箱不开放文件系统或通用系统命令。日志保留 250 条内存记录及最多五份 5 MiB 左右的文件。

## 常见问题

- **通知没有横幅**。macOS 在「系统设置 → 通知 → Electron Lab Dev」允许通知并开启横幅，检查专注模式。[开发版](../scripts/mac-dev.ts)使用独立签名副本，与安装版分别授权。「系统已接收通知」仅表示请求已送达系统。Windows 在安装版核对开始菜单快捷方式和应用身份。
- **快捷键冲突**。开发版和测试版只能有一个注册同一快捷键。退出冲突的实例或应用，在「设置」中重新启用快捷键。
- **页面空白**。检查 `out/preload/index.cjs` 和控制台 CSP 错误，保持沙箱开启。
- **更新失败**。确认服务带有 `--next`、端口 8787 可用，核对清单名与架构。下载失败后可重试。
- **恢复配置**。版本变化时，旧配置保存在对应 `userData` 下的 `config.json.previous`。先退出应用并备份当前配置，再恢复兼容版本的数据。
