# Testing and verification

**English** | [简体中文](verification.zh-CN.md)

## Automated coverage

| Check | Coverage |
|---|---|
| `pnpm test` | [Unit tests](../tests/unit/) cover origins, paths, arguments, tray exit conditions, update retries, manifest validation, and recovery after failed CDN readback. |
| `pnpm test:e2e` | [Real window tests](../tests/e2e/desktop.spec.ts) check page and CSP errors, echo recipients, shared counts, task cancellation and recovery, themes, close-to-tray behavior, and secondary window destruction. |
| File preview within E2E | A [mock file picker](../tests/e2e/file-preview.ts) selects real files to test the 2 MiB limit, encoding, extensions, cancellation, and log privacy. |
| [Two-version test](../README.md#test-a-local-update) | A local feed exercises update checks, downloads, and the installation prompt. The test selects 稍后安装 (install later). |

## Build size

Run `pnpm build` followed by `pnpm size:check`. The [size check](../scripts/size-report.ts) limits gzipped JavaScript to 500 KiB for the home page and 1.2 MiB for the entire renderer. Static assets and icons have a 2 MiB limit. Package the app first to check for duplicate dependencies in the package.

Run `pnpm analyze` to generate `bundle.html`, `modules.json`, and `size.json` in `reports/`. The check fails if an artifact grows more than 10% above the [baseline](../config/size-baseline.json) for its platform and type. For the first official release, review dependency, Electron version, and signing changes before updating the baseline with package names and byte counts from the report.

## Completed local tests

Test packages for 1.0.0 and 1.0.1 were built for macOS arm64, macOS x64, and Windows x64. Checks covered manifests, architectures, sizes, SHA-512 hashes, and differential update files. On Apple Silicon, the app was copied from the DMG and launched after ejecting the image. Preload, the worker, and downloading 1.0.1 from 1.0.0 were verified. Installation remains unverified.

## Before release

- On a real Windows x64 system, test a fresh NSIS install, shortcuts, notifications, tray, upgrade, uninstall, and reinstall. Check creation and removal of the application and Start menu and desktop shortcuts, plus retention of user settings.
- On both Intel and Apple Silicon Macs, check Developer ID, the notarization ticket, first launch, immediate restart and installation from the old version, the new version number, and retained settings. Confirm close-to-tray behavior does not block updates.
- Test repeated launches, system shutdown, tray menus, occupied global shortcuts, notification permissions, network loss, invalid signatures and feeds, and switching between displays.
- In a protected GitHub environment, verify Windows hardware signing, Apple notarization, OIDC, OSS/CDN uploads, Range requests, staged rollout, and manifest recovery. Retain approval, verification, and download logs. No external upload or official release has taken place.
