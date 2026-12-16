# 发布操作手册

[English](release.md) | **简体中文**

## GitHub Releases

使用 [GitHub Release](../.github/workflows/github-release.yml) 直接提供下载。下方编号章节介绍独立的 OSS/CDN 签名发布流程。同一个正式版标签只选一条发布路径。直发包使用独立的 Electron Lab GitHub 用户目录，需手动更新，无需云服务或签名凭据。macOS 仅临时签名、未经公证，Windows 未签名，系统可能阻止安装。

| 平台 | 架构 | 下载格式 |
|---|---|---|
| macOS | arm64、x64、universal | DMG、ZIP |
| Windows | x64、arm64 | NSIS EXE |
| Linux | x64、arm64 | AppImage、DEB |

Electron 45.7.0 不提供 Windows ia32 和 Linux armv7l 二进制包。此工作流不提交应用商店。

1. 将工作流合入 main。保护 main 和版本标签，确认仓库规则允许发布任务使用具有 `contents: write` 权限的 GitHub 令牌更新 main 和创建 v* 注释标签。原子推送受阻时发布停止。
2. 选择 **Actions → GitHub Release → Run workflow → main**。选择 `patch`（1.0.0 → 1.0.1）、`minor` 或 `major`。可在 `release_note` 填写中文摘要。默认勾选 `preview_only`，可查看分组提交记录并运行桌面 CI 和七项构建，不发布。预览与正式发布分开运行，发布前再次核对源码 SHA。
3. 获得发布授权后取消勾选 `preview_only` 并重新运行。文件无变化时跳过。工作流校验产物后，将 package.json、CHANGELOG.md 的提交和版本标签原子推送，上传 12 个安装包和 SHA256SUMS 到草稿，核对 GitHub 摘要后公开为 Latest 正式版。内置令牌可避免触发另一条标签推送工作流。检查 [Releases](https://github.com/txiejun/electron-lab/releases) 并在各平台验收安装。
4. 推送前 main 有新提交时重新运行。推送成功后若中断，从 main 重新触发可复用原运行的 `binary-*` 产物（保留 14 天）续发待完成版本。标签记录运行 ID 和 SHA256SUMS 摘要。后续提交留给下一版。重试前核对运行摘要、草稿和标签。产物过期、标签冲突或摘要不符时停止排查，不移动标签或覆盖已发布附件。

## 1. 先在本地验证

按 [本地升级演练](../README.zh-CN.md#本地升级演练) 构建测试包。不要直接调用 electron-builder，应用 ID、渠道、版本、更新地址及签名要求由 [构建脚本](../scripts/build-release.ts) 和 [环境配置](../config/release.ts) 注入。每次打包都会重建该渠道和架构的输出目录。`--next` 使用独立目录。不要将需要保留的资料放在这些目录中。

| 环境 | 产品名 | 更新源 |
|---|---|---|
| 开发 | Electron Lab Dev | 不检查 |
| 本地测试 | Electron Lab Test | http://127.0.0.1:8787/test/目标架构/ |
| Beta | Electron Lab Beta | UPDATE_BASE_URL/beta/目标架构/ |
| 正式 | Electron Lab | UPDATE_BASE_URL/stable/目标架构/ |

应用名决定 userData、会话存储与单实例锁目录。正式 APP_ID、Windows 发布者、macOS 开发团队、域名、产品名确定后应长期保持一致。Beta 的 APP_ID 会追加 .beta。macOS 本地包使用 ad hoc 签名，Windows 测试包无可信签名。发布前完成[平台验收](verification.zh-CN.md#正式发布前仍需验证)。

## 2. 配置云端

1. 建立独立私有 OSS Bucket，开启版本控制和访问日志，至少保留最近五个稳定版本及必要的差分文件。CDN 获得私有 Bucket 回源权限。示例应用通过公共 HTTPS 地址下载，未配置用户登录鉴权。
2. 将自有域名绑定 CDN，配置 CNAME、TLS 证书和强制 HTTPS。使用中国内地节点前完成域名备案。CDN 路径与 OSS 路径保持一致，禁用安装包转码、重写和自动压缩。
3. 对所有 .yml 文件设置不缓存和错误状态不缓存。EXE、ZIP、DMG、blockmap 使用带版本号的不可变文件名，可缓存一年。开启 Range 回源。发布脚本要求单字节请求得到 206 和准确 Content-Range。
4. 创建 RAM OIDC 身份提供者，使用 GitHub 的 https://token.actions.githubusercontent.com，受众 sts.aliyuncs.com。角色信任条件限定仓库和 production 环境，主体为 `repo:OWNER/REPO:environment:production`。在 GitHub 环境中仅允许受保护的版本标签。使用 [阿里云官方 Action](https://github.com/aliyun/configure-aliyun-credentials-action) 换取短期 STS。
5. RAM 角色只允许发布前缀内必要的 oss:GetObject、oss:PutObject，以及对更新清单的 oss:DeleteObject（首次发布失败时撤销）。允许 cdn:RefreshObjectCaches。若采用 KMS 加密，按实际密钥策略授予相应访问权限。不要把长期 AccessKey 写入应用或源码。

## 3. GitHub 与证书

在 GitHub 创建 signing 和 production 两个受保护环境，配置 v* 标签保护规则、允许的部署标签和审核人。没有受保护标签时 release 工作流将跳过。只给受信任的私有发布仓库分配硬件签名机器，限制 Runner Group 仅允许调用本仓库受保护的发布工作流，禁止 PR 和任意工作流访问。

**Repository Variables**

| 名称 | 值 |
|---|---|
| APP_ID | 自有反向域名应用 ID，禁止 com.example 前缀 |
| UPDATE_BASE_URL | 例如 https://updates.your-domain.com/electron-lab |
| OSS_PREFIX | electron-lab，与 URL 路径一致 |
| OSS_BUCKET | 专用 Bucket 名称 |
| OSS_REGION | 例如 oss-cn-hangzhou |
| ALIYUN_ROLE_ARN | RAM 发布角色 ARN |
| ALIYUN_OIDC_PROVIDER_ARN | OIDC 提供者 ARN |
| WINDOWS_PUBLISHER_NAME | 代码签名证书的发布者名称 |

**signing 环境 Secrets**

- MAC_CSC_LINK 为 Developer ID Application 证书和私钥导出的 P12 的 Base64 内容。MAC_CSC_KEY_PASSWORD 为 P12 密码。
- APPLE_ID、APPLE_APP_SPECIFIC_PASSWORD、APPLE_TEAM_ID 用于公证。macOS 正式构建开启 Hardened Runtime、JIT entitlement、签名、公证和票据装订。流水线校验 codesign、spctl 和 stapler。
- Windows 使用标签为 self-hosted、Windows、X64、signing 的受控机器。为 Runner 运行身份安装硬件密钥驱动和证书、Windows SDK 的 SignTool、PowerShell 7。配置签名设备的合法授权方式，确保可以非交互签名。流水线检查安装包和主程序的 Authenticode 签名、时间戳、发布者。
- macOS 首装用 DMG，自动更新用 ZIP。Windows 使用 NSIS EXE。不可遗漏更新清单和生成的 blockmap。参考 [macOS 公证](https://www.electron.build/v26/docs/notarization/) 和 [Windows 签名](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/)。

## 4. 版本与发布

[CI](../.github/workflows/ci.yml) 在两种系统上检查源码并运行生产 UI、打包和测试更新下载。[Release](../.github/workflows/release.yml) 对受保护版本标签执行独立的三架构签名矩阵。实际上传前需通过环境保护。仓库第一次发布前，先将源文件和锁文件提交到自己的 GitHub 仓库，设置 main 及标签规则。

```sh
# 首次发布 package.json 当前的 1.0.0 时只创建对应标签
git tag -a v1.0.0 -m "First stable release"
git push origin main --follow-tags

# 后续补丁版本，从干净的主分支运行
pnpm version patch
git push origin main --follow-tags
```

Beta 独立使用如 `pnpm version 1.1.0-beta.1`，对应清单 beta.yml 和 beta-mac.yml。正式清单 latest.yml 和 latest-mac.yml。tag 必须与 package.json 对齐。发布凭据只在签名或上传步骤可用。

[发布脚本](../scripts/publish.ts) 先验证本地清单和 SHA-512，再上传版本化文件和 history/版本.yml，拒绝同名不同内容。它会从 CDN 完整下载核对文件和 Range，所有架构都通过之后才切换清单，最后请求刷新并回读。回读失败会尽力恢复之前的清单。多个 OSS 对象无法原子切换，如果流水线中断，需检查三个目录及 OSS 历史版本。发布日志不包含长期密钥。

## 5. 灰度、恢复与观测

正式首次放量默认为 5%，Beta 为 100%。在 Release → Run workflow 选择已经发布的目标标签。输入 action、version 和 percent，版本号不带 v。

- **rollout** 只修改仍在当前清单中的版本。依次使用 5、20、50、100。检查 OSS/CDN 状态码、安装失败反馈、应用日志中的版本变化和更新失败。首版没有远程用户遥测，需要人工判断是否扩量。
- **restore** 选择上一稳定标签，填其版本号和 100。脚本读取相应历史清单并验证 CDN 文件。已安装新版本的用户不会自动降级，须发布更高修复版本。保留可以直接下载的修复安装包。
- 若 CDN 回读未及时生效，先核对 OSS 当前及历史清单，手动刷新 CDN，再从其他网络复查。若生产密钥或签名失效，暂停发布并核实证书，不要关闭客户端签名校验。

[自动更新说明](https://www.electron.build/v26/docs/features/auto-update/) 适用于项目锁定的 builder 26 与 updater 6。SHA-512 校验依赖可信更新清单，正式客户端还依赖 HTTPS、平台代码签名和受控发布权限。迁移到 27/7 前另行评估清单签名、密钥分发及灰度调整后重新签名。
