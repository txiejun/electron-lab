# Release guide

**English** | [简体中文](release.zh-CN.md)

## GitHub Releases

Use [GitHub Release](../.github/workflows/github-release.yml) for direct downloads. The numbered sections below describe the separate signed OSS/CDN workflow. Choose one distribution path for a stable tag. GitHub builds use their own Electron Lab GitHub profile and manual updates. They need no cloud or signing credentials. macOS uses ad hoc signing without notarization and Windows is unsigned. OS policy may block installation.

| Platform | CPU | Downloads |
|---|---|---|
| macOS | arm64, x64, universal | DMG, ZIP |
| Windows | x64, arm64 | NSIS EXE |
| Linux | x64, arm64 | AppImage, DEB |

Electron 45.7.0 provides neither Windows ia32 nor Linux armv7l binaries. This workflow does not submit to stores.

1. Make the workflow available on main. Protect main and release tags and check that repository rules allow the publishing job's GitHub token to update main and create annotated v* tags with `contents: write`. A blocked atomic push stops the release.
2. Select **Actions → GitHub Release → Run workflow → main**. Choose `patch` (1.0.0 → 1.0.1), `minor` or `major`. Optionally supply a Chinese summary in `release_note`. Leave `preview_only` checked to review the commit groups and run desktop CI and seven builds without publishing. Preview and publish are separate runs. Check the source SHA again before publishing.
3. With release approval, clear `preview_only` and run again. Unchanged trees are skipped. The job verifies checksums, atomically pushes package.json and CHANGELOG.md with the version tag, uploads 12 downloads and SHA256SUMS to a draft, checks GitHub digests and publishes a stable Latest release. The built-in token avoids triggering the separate tag push workflow. Check [Releases](https://github.com/txiejun/electron-lab/releases) and test installation on each platform.
4. If main advances before reservation, start again. After a successful push, dispatch again from main to resume the pending version using the original run's `binary-*` artifacts (14 days). The tag records the run ID and SHA256SUMS digest. New commits wait for the next version. Check the run summary, draft and tag before retrying. Stop on missing artifacts, conflicting tags or digest mismatches. Never move tags or replace published assets.

## 1. Verify locally

Follow the [local update test](../README.md#test-a-local-update) to build test packages. Avoid invoking electron-builder directly. The [build script](../scripts/build-release.ts) and [environment configuration](../config/release.ts) supply the app ID, channel, version, update URL, and signing requirements. Each build recreates the output directory for its channel and architecture. `--next` uses a separate directory. Keep files you need to preserve outside these directories.

| Environment | Product | Update feed |
|---|---|---|
| Development | Electron Lab Dev | Disabled |
| Local test | Electron Lab Test | `http://127.0.0.1:8787/test/<target>/` |
| Beta | Electron Lab Beta | `UPDATE_BASE_URL/beta/<target>/` |
| Stable | Electron Lab | `UPDATE_BASE_URL/stable/<target>/` |

The app name determines the directories for `userData`, session storage, and the single-instance lock. Keep the production `APP_ID`, Windows publisher, macOS developer team, domain, and product name stable. Beta adds `.beta` to the app ID. Local macOS packages use ad hoc signatures. Windows test packages lack a trusted signature. Complete the [platform checks](verification.md#before-release) before release.

## 2. Configure cloud services

1. Create a dedicated private OSS bucket with versioning and access logs. Keep at least the last five stable releases and required differential update files. Grant the CDN access to the private origin. The sample app downloads over public HTTPS without user authentication.
2. Connect your domain to the CDN. Configure CNAME, TLS, and HTTPS enforcement. Complete domain registration requirements before using mainland China nodes. Match CDN paths to OSS paths. Disable transcoding, rewriting, and automatic compression for installers.
3. Disable caching for all `.yml` files and error responses. Use immutable, versioned filenames for EXE, ZIP, DMG, and blockmap files. These can be cached for one year. Enable Range requests to the origin. The publish script expects a single-byte request to return 206 and an accurate `Content-Range`.
4. Create a RAM OIDC provider with issuer `https://token.actions.githubusercontent.com` and audience `sts.aliyuncs.com`. Restrict role trust to the repository and production environment with subject `repo:OWNER/REPO:environment:production`. Allow only protected version tags in the GitHub environment. Use the [Alibaba Cloud action](https://github.com/aliyun/configure-aliyun-credentials-action) to obtain temporary STS credentials.
5. Limit the RAM role to required `oss:GetObject` and `oss:PutObject` access under the release prefix. Allow `oss:DeleteObject` only for update manifests so a failed first release can be withdrawn. Allow `cdn:RefreshObjectCaches`. For KMS encryption, grant access according to the key policy. Never embed long-lived AccessKeys in the app or source.

## 3. Configure GitHub and signing

Create protected GitHub environments named `signing` and `production`. Configure `v*` tag protection, permitted deployment tags, and reviewers. The release workflow skips unprotected tags. Assign hardware signing machines only to trusted private release repositories. Restrict the runner group to this repository's protected release workflow. Block pull requests and other workflows from accessing it.

**Repository variables**

| Name | Value |
|---|---|
| APP_ID | Reverse-domain ID you own. The `com.example` prefix is forbidden. |
| UPDATE_BASE_URL | For example, `https://updates.your-domain.com/electron-lab` |
| OSS_PREFIX | `electron-lab`, matching the URL path |
| OSS_BUCKET | Dedicated bucket name |
| OSS_REGION | For example, `oss-cn-hangzhou` |
| ALIYUN_ROLE_ARN | RAM release role ARN |
| ALIYUN_OIDC_PROVIDER_ARN | OIDC provider ARN |
| WINDOWS_PUBLISHER_NAME | Publisher name on the code signing certificate |

**Signing environment secrets and setup**

- Set `MAC_CSC_LINK` to the Base64-encoded P12 exported with the Developer ID Application certificate and private key. Set `MAC_CSC_KEY_PASSWORD` to the P12 password.
- Supply `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` for notarization. Production macOS builds enable Hardened Runtime, the JIT entitlement, signing, notarization, and ticket stapling. The pipeline verifies the result with `codesign`, `spctl`, and `stapler`.
- Use a controlled Windows runner labeled `self-hosted`, `Windows`, `X64`, and `signing`. Install the hardware key driver and certificate, Windows SDK SignTool, and PowerShell 7 for the runner account. Configure authorized noninteractive signing on the device. The pipeline checks Authenticode signatures, timestamps, and publishers for both installer and main executable.
- Use DMG for a fresh macOS install, ZIP for macOS updates, and NSIS EXE for Windows. Include update manifests and generated blockmaps. See [macOS notarization](https://www.electron.build/v26/docs/notarization/) and [Windows signing](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/).

## 4. Version and publish

[CI](../.github/workflows/ci.yml) checks source code, tests the production UI, packages the app, and tests update downloads on both operating systems. [Release](../.github/workflows/release.yml) runs a separate signing matrix for three architectures on protected version tags. Uploads require environment approval. Before the first release, commit the source and lockfile to your own GitHub repository and configure rules for main and tags.

```sh
# For the first release, tag the existing package.json version 1.0.0.
git tag -a v1.0.0 -m "First stable release"
git push origin main --follow-tags

# For later patches, start on a clean main branch.
pnpm version patch
git push origin main --follow-tags
```

Version beta releases separately with a command such as `pnpm version 1.1.0-beta.1`. Beta uses `beta.yml` and `beta-mac.yml`. Stable uses `latest.yml` and `latest-mac.yml`. The tag must match package.json. Release credentials are available only during signing or upload.

The [publish script](../scripts/publish.ts) checks local manifests and SHA-512 hashes before uploading versioned files and `history/<version>.yml`. It rejects conflicting content at an existing name. It downloads full files from the CDN and checks Range requests. Only after all architectures pass does it switch manifests, request a refresh, and read them back. If readback fails, it attempts to restore previous manifests. OSS cannot switch multiple objects atomically. If the pipeline stops midway, inspect all three directories and OSS version history. Release logs exclude long-lived keys.

## 5. Roll out, recover, and monitor

Stable releases start at 5% by default and beta releases at 100%. Under Release → Run workflow, select the published target tag. Enter `action`, `version`, and `percent`. Omit the leading `v` from the version.

- **rollout** changes only the version still listed in the current manifest. Progress through 5%, 20%, 50%, and 100%. Review OSS/CDN status codes, installation failure reports, version changes in app logs, and update failures. The initial release has no remote user telemetry, so decide manually when to expand.
- **restore** uses the previous stable tag. Enter its version and 100%. The script reads the historical manifest and verifies CDN files. Users who already upgraded will not downgrade automatically. Publish a fix with a higher version and keep a direct download available for the corrected installer.
- If CDN readback lags, inspect current and historical OSS manifests, refresh the CDN manually, then check from another network. If production credentials or signing fail, pause releases and verify certificates. Keep client signature checks enabled.

The [auto-update guide](https://www.electron.build/v26/docs/features/auto-update/) applies to the project's pinned builder 26 and updater 6. SHA-512 verification depends on trusted manifests. Production clients also rely on HTTPS, platform code signing, and restricted release permissions. Before migrating to 27/7, assess manifest signing, key distribution, and re-signing after rollout changes.
