# Architecture and IPC

**English** | [简体中文](architecture.zh-CN.md)

[View the process diagram](images/electron-architecture.png)

## Main process startup

Follow the eight stages in [main()](../src/main/index.ts). Filter 运行日志 by `[启动]` to see each stage, completion of main process initialization, and the first main window page load. Times are cumulative milliseconds since entering main().

1. [Set the app identity and profile directory](../src/main/profile.ts), declare scheme privileges, and acquire the single-instance lock. Then set up window broadcasts and start logging.
2. Wait for Electron to become ready before [registering resource and permission handlers](../src/main/protocol.ts).
3. [Restore saved state](../src/main/services/store.ts) and log any version change.
4. Initialize [exit state](../src/main/lifecycle.ts) and connect [background tasks and updates](../src/main/background.ts).
5. Prepare window controls, [preferences](../src/main/services/preferences.ts), and the [counter](../src/main/services/counter.ts).
6. Register [IPC request handlers](../src/main/handlers.ts), create the tray, and display the saved count.
7. Apply the theme and shortcut, then open the main window. Packaged apps schedule update checks after the first page load.
8. Bind activation, system shutdown, and quit cleanup handlers.

## Follow a click on the plus button

1. The [home page](../src/renderer/src/pages/Home.tsx) calls `window.desktop.counter.increment()`. React uses `useLive` to subscribe before fetching the initial value so a late response cannot overwrite a newer event.
2. [Preload](../src/preload/index.ts) exposes specific methods through `contextBridge` and forwards the call to `counter:increment`. Requests return promises. Each subscription returns a cleanup function that removes only its own listener.
3. The [main process](../src/main/index.ts) registers one set of handlers at startup. [IPC validation](../src/main/ipc.ts) checks the window, main frame, origin, and [arguments with Zod](../src/main/services/policy.ts). The counter handler calls `change` to persist the count, update the tray, and broadcast `counter:changed`.
4. [Shared contracts](../src/shared/contracts.ts) define requests, return types, and event payloads. The renderer cannot choose arbitrary IPC channels. Failed requests return a safe error code and a message in Chinese.
5. The tray calls the same `change` function. A worker sends progress to its parent process. The main process forwards only messages for the current task and ignores stale ones. Starting a task returns the ID required to cancel it.

## Lab guide

Run `pnpm dev`. Try the labs in any order. A is the main window and B is a second window opened from the home page.

| Article section | What to try and observe | Code or test |
|---|---|---|
| 2–3 Processes and state | Increment in A, then open B. B immediately shows the latest count. Quit and reopen the app to check persistence. | [Main process](../src/main/index.ts) and [useLive](../src/renderer/src/ui.ts) |
| 4.1 Window security | In DevTools, verify that `typeof window.require` returns `undefined`. Run E2E tests after building to check for page and CSP errors under the custom protocol. | [Entry and resource checks](../src/main/services/policy.ts) |
| 4.2–4.3 Messaging | Open IPC 通信 in both windows. Click 请求响应 in A. Only A receives the echo. Click 广播计数 +1 and both counts change. Expand 如何读懂下方的 IPC 记录？ The newest entries appear first, so the earlier broadcast appears below the request duration. | [IPC page](../src/renderer/src/pages/IPC.tsx) |
| 4.3 Input validation | Click 验证参数上限. A 4,096-character input echoes back, while 4,097 characters trigger `INVALID`. Filter by `warn` below and check that only the rejected channel is logged. | [Input rules](../src/main/services/policy.ts) |
| 5.1 Lifecycle | Enable close-to-tray, close B and then A, and restore A from the tray. In 运行日志, filter by `窗口 #` and read each window's events from bottom to top. B goes from `close` to `closed`. A intercepts `close`, hides, and keeps its ID when restored. | [Windows](../src/main/windows.ts) and [tray](../src/main/tray.ts) |
| 5.2 Files | Choose 打开文件 on the home page to preview UTF-8 text. Try a text file larger than 2 MiB and check the error. | [File reader](../src/main/services/system.ts) and [temporary file tests](../tests/e2e/file-preview.ts) |
| 5.3 Worker | In 后台任务, start a task in A and cancel it in B. Simulate a failure, compare both windows, then restart the task and let it finish. | [Task service](../src/main/services/task.ts) |
| 6 Builds and updates | Run `pnpm build` and `pnpm size:check`. Development builds disable updates. Use two packaged versions to verify downloads. | [Local update test](../README.md#test-a-local-update) and [platform checklist](verification.md) |

## Build boundaries

The [multi-entry configuration](../electron.vite.config.ts) emits adjacent ESM files for the main process and worker, plus a separate `index.cjs` for sandboxed preload. Electron Builder collects the main process dependencies `electron-store`, `electron-log`, `electron-updater`, and `zod`. Vite bundles React, Ant Design, and icons. Listing them as development dependencies avoids copying entire packages into the ASAR again.

The home page loads immediately. Other pages use `React.lazy`. Named ESM imports let Vite remove unused code. Splitting chunks changes the initial load, but the installer still ships every page. The report lists Rollup's rendered lengths under `modules`. Gzip sizes come from actual output files and cannot be calculated by adding module lengths.

Production pages load controlled resources from `app://desktop/` only. Scripts must share the page origin. Style tags use a per-document nonce and layout can use inline style attributes. The build adds the missing nonce to temporary style tags that rc-util creates outside ConfigProvider. After upgrading Ant Design or rc-util, rerun E2E tests and check the console for CSP violations. The sandbox exposes no filesystem access or general system commands. Logs retain 250 entries in memory and up to five files of roughly 5 MiB each.

## Troubleshooting

- **Missing notification banners.** On macOS, enable notifications and banners under System Settings → Notifications → Electron Lab Dev and check Focus. The [development app](../scripts/mac-dev.ts) uses a separately signed copy with its own permissions. 系统已接收通知 confirms only that the OS received the request. On Windows, check the installed app's Start menu shortcut and identity.
- **Shortcut conflicts.** Only one development or test instance can register a given shortcut. Quit the conflicting instance or app and re-enable the shortcut in 设置.
- **Blank page.** Check `out/preload/index.cjs` and console CSP errors. Keep the sandbox enabled.
- **Update failure.** Check that the server uses `--next`, port 8787 is available, and the manifest name and architecture match. Retry failed downloads.
- **Restore settings.** When versions change, the app saves the old configuration as `config.json.previous` under the corresponding `userData` directory. Quit and back up current settings before restoring data from a compatible version.
