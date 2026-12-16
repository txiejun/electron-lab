# Electron Lab

**English** | [简体中文](README.zh-CN.md)

Explore Electron IPC, desktop APIs, and automatic updates with a counter shared across windows. All seven pages run locally without an account or backend server.

## Quick start

Use Node.js 22.12+ and pnpm 10.33.4 as specified in [package.json](package.json). If you use Corepack bundled with Node.js 22, run `corepack enable pnpm` first.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The first install downloads Electron. For daily development, run `pnpm dev` and reinstall when dependencies or the lockfile change. React pages support hot reload. Press Ctrl+C to stop the dev server.

## Three things to try

1. **Sync two windows.** Click + on the home page, then open a new window. Choose 计数 +1 (increment) from the tray and watch both counters.
2. **Compare IPC messages.** Open IPC 通信 in both windows. In one window, click 请求响应 (request a reply), then 广播计数 +1 (broadcast an increment). Compare the replies and counts. Expand 如何读懂下方的 IPC 记录？ for help reading the log.
3. **Trace the window lifecycle.** Close the new window, then the main window. By default the main window hides in the tray. Press Cmd/Ctrl+Shift+H to restore it. In 运行日志 (runtime logs), filter by `窗口 #` to compare hiding a window with destroying it. Choose 退出应用 (quit) from the tray to exit completely.

See the [lab guide](docs/architecture.md#lab-guide) for file previews, background tasks, and security checks. See [troubleshooting](docs/architecture.md#troubleshooting) for notification or shortcut issues.

## Common commands

| Command | Purpose |
|---|---|
| `pnpm lint`, `pnpm typecheck` | Check code style and types |
| `pnpm test`, `pnpm test:e2e` | Run unit tests, then build and test real windows |
| `pnpm build`, `pnpm size:check` | Build into `out/`, then check sizes and duplicate dependencies |
| `pnpm analyze` | Rebuild and generate size reports |

Save terminal output in [logs/](logs/) with a command such as `pnpm build >> logs/build.log 2>&1`. To view application logs, choose 运行日志 → 打开日志目录.

## Test a local update

Development builds disable updates. Quit Electron Lab Test first. The test resets the test app's counter and theme. Choose one command for your platform to build the older version.

| Apple Silicon | Intel Mac | Windows x64 |
|---|---|---|
| `pnpm build:mac:arm64` | `pnpm build:mac:x64` | `pnpm build:win` |

Build the next patch, verify both versions, and test the download. The source version stays unchanged.

```sh
pnpm build:next
pnpm release:verify
pnpm release:verify --next
pnpm test:packaged --next
```

The test starts a temporary feed at `127.0.0.1:8787`, downloads the update, selects 稍后安装 (install later), and stops the server. Verify installation and restart separately. To try it manually, replace the last command with `pnpm update:server --next`, launch the older build from `release/test/`, and open 自动更新 (automatic updates). Use test builds locally only.

## GitHub downloads

Get standalone packages from [Releases](https://github.com/txiejun/electron-lab/releases). Maintainers can preview a version bump and the changelog in **Actions → GitHub Release**. See the [release guide](docs/release.md#github-releases) for signing limits, publishing and retries.

## Project documentation

- [Architecture and labs](docs/architecture.md) covers process boundaries, source files, and troubleshooting.
- [Testing and verification](docs/verification.md) covers automated checks, size limits, and platform tests.
- [Release guide](docs/release.md) covers signing, notarization, update feeds, staged rollouts, and recovery.
