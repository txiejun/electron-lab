# 架构与 IPC

## 从加号开始读

1. [首页](../src/renderer/src/App.tsx) 调用 window.desktop.counter.increment()。React 通过 useLive 先订阅事件再读取初值，避免较晚的首次查询覆盖新事件。
2. [Preload](../src/preload/index.ts) 用 contextBridge 暴露明确的方法，转发到 counter:increment。调用层返回 Promise。订阅返回只移除对应监听器的清理函数。
3. [主进程](../src/main/index.ts) 在应用启动时注册一套处理器，校验窗口、主 frame、来源和 [Zod 参数](../src/main/services/policy.ts)，调用 change，保存新计数、更新托盘并广播 counter:changed。
4. [共享契约](../src/shared/contracts.ts) 定义请求、返回类型与事件载荷。渲染层无法自行指定 IPC 通道。请求失败以安全错误码和中文提示返回。
5. 托盘调用同一个 change。工作进程通过父子消息发送进度，主进程只转发当前任务，忽略过期消息。启动时返回任务 ID，取消需提供同一个 ID。

| 实验 | 观察点 |
|---|---|
| IPC 通信 → 单向通知 | send/on 仅表示发送请求，系统是否显示取决于授权 |
| IPC 通信 → 请求响应 | invoke/handle 返回输入的文本，日志只记录通道及耗时 |
| 托盘 → 计数 +1 | 主进程向所有活动窗口广播，无需刷新 |
| 后台任务 → 模拟异常 | 独立进程退出，主窗口继续工作，可再次启动 |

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
