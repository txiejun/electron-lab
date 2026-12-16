# Git workflow

Keep `main` buildable. Work in small, independently verifiable changes. Include the tests and documentation needed to understand each change.

## Branches

Use the current branch and worktree by default. Before switching branches, check `git status --short --branch`. Preserve staged, unstaged, and untracked work. Do not stash, discard, or reset someone else's changes to make a switch succeed.

When asked to create a task branch, fetch and verify the latest `origin/main`. The following example assumes a clean worktree and a successful fetch.

```sh
git fetch origin main
git log -1 --oneline origin/main
git switch --no-track -c feature/system-notification origin/main
```

If local commits are ahead of `origin/main`, they stay on the original branch. Check whether the task depends on them before branching.

Use short, lowercase English names with hyphens. An issue number may precede the description, as in `fix/42-tray-icon`. Preserve a requested name that follows this convention. Omit tool prefixes such as `codex/`.

| Branch                        | Purpose                                               |
| ----------------------------- | ----------------------------------------------------- |
| `main`                        | Long-lived integration branch                         |
| `feature/system-notification` | New or expanded functionality                         |
| `fix/tray-icon`               | Defect in normal development                          |
| `hotfix/update-crash`         | Urgent fix for an affected release                    |
| `refactor/ipc-service`        | Internal restructuring with unchanged behavior        |
| `docs/development-guide`      | Documentation                                         |
| `test/window-restore`         | Test coverage                                         |
| `chore/update-dependencies`   | Maintenance                                           |
| `release/1.2.0`               | Optional stabilization work when explicitly requested |

For a hotfix, verify which version is affected. Branch from the relevant release tag or maintenance line if `main` contains unrelated unreleased changes. Bring the verified fix back to `main` where applicable.

## Commits

Follow Conventional Commits. Write the subject in English as `type(scope): summary` or `type: summary`. Use a lowercase type, an optional scope naming the affected module, and a short imperative summary without a trailing period. Keep each commit focused on one purpose.

| Type       | Example                                                 |
| ---------- | ------------------------------------------------------- |
| `feat`     | `feat(notification): show native desktop notifications` |
| `fix`      | `fix(tray): restore the main window on activation`      |
| `docs`     | `docs: explain local development`                       |
| `style`    | `style(renderer): format JSX with Prettier`             |
| `refactor` | `refactor(ipc): extract sender validation`              |
| `perf`     | `perf(renderer): lazy-load the settings page`           |
| `test`     | `test(updater): cover interrupted downloads`            |
| `build`    | `build(mac): include tray icons in the app bundle`      |
| `ci`       | `ci: run desktop tests on Windows`                      |
| `chore`    | `chore: refresh editor settings`                        |
| `revert`   | `revert(tray): restore the previous close behavior`     |

Use the body to explain motivation, impact, or compatibility. Include an issue reference when available. For a revert, identify the reverted commit and explain why. For a breaking change, add `!` before the colon and a `BREAKING CHANGE:` footer describing the migration. This hypothetical example changes an IPC method.

```text
feat(ipc)!: rename the counter subscription method

BREAKING CHANGE: Replace window.desktop.counter.onChange with
window.desktop.counter.subscribe and keep calling the returned cleanup function.
```

## Review and merge

1. Run the [checks relevant to the change](../../AGENTS.md#development-and-verification). Stage only the intended files or hunks. Inspect `git diff --cached` and run `git diff --cached --check`. Exclude secrets, signing material, generated builds, logs, and reports.
2. After the checks pass, commit the task locally unless the user asks to skip it. Preserve unrelated staged changes. If verification fails or is blocked, explain what remains before committing.
3. Before an authorized push, verify the target and inspect all outgoing commits. For a branch based on main, use `git log --oneline origin/main..HEAD`. Stop if the range includes work outside the authorization. Never force-push or rewrite shared history.
4. Follow the target branch's protection rules. Use a pull request when required. Describe the scope, verification results, and any migration steps. For a squash merge, use a commit-style title. Merge only with authorization and after review and required CI checks pass.
5. Preserve valid changes from both sides when resolving conflicts. Rerun affected checks before merging. Confirm the change reached the target before removing a task branch. Obtain permission before deleting remote branches.

## Releases

Use a verified commit on `main` for routine releases. A release branch alone does not publish anything. The [release workflow](../../.github/workflows/release.yml) checks for a protected version tag matching the version in [package.json](../../package.json), such as `v1.2.0` or `v1.2.0-beta.1`.

A branch push does not authorize a release. Get explicit approval for tagging and publishing before pushing a release tag, since that push can start publication. Follow the [release guide](../release.md) for signing, staged rollout, and recovery. Never move a published tag.
