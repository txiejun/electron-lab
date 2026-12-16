# Electron Lab repository guidance

## Start here

- Read the [README](README.md) for setup and daily development. Check [package.json](package.json) for the Node.js requirement, pinned pnpm version, and available scripts.
- Read the [architecture guide](docs/architecture.md) before changing process boundaries or IPC. Use the [verification checklist](docs/verification.md) for platform tests and the [release guide](docs/release.md) for packaging and updates.
- Use paired CommonMark **bold** in chat replies. Keep punctuation that follows a bold label outside the markers, as in **Result**: passed.

## Documentation

- Keep the README focused on the project, quick start, and common workflows. Keep engineering procedures in `docs/` and actionable agent instructions here.
- Use English kebab-case for new guide filenames. Keep English as the default in `README.md` and project guides under `docs/`. Pair each with a Simplified Chinese sibling such as `README.zh-CN.md` or `architecture.zh-CN.md`.
- Add, revise, move, or remove project explanations in both languages in the same commit. Keep examples, warnings, commands, and verification status equivalent.
- Place an English / 简体中文 switch below each title. Bold the current language and link to its counterpart. Keep guide links and section anchors in the reader's language. Check both README reading lists, switches, and links after edits.
- Keep repository rules here and in `docs/engineering/`. The [Git workflow](docs/engineering/git-workflow.md) and other contributor rules are outside the bilingual project guides and both README reading lists.
- Keep examples, commands, and comments in sync with the implementation.

## Scope and readability

- Inspect the working tree before editing. Preserve unrelated changes and keep each task focused on a verifiable outcome.
- Reuse existing components and utilities before adding dependencies or abstractions. Preserve third-party licenses and attribution.
- Give each handwritten source file one primary responsibility. Aim for 300 lines or fewer and split larger files along responsibility boundaries when extending them.
- Use descriptive names, straightforward control flow, and explicit field mappings at trust boundaries. Start primary source files with a short description of their purpose. Explain non-obvious ordering, constraints, and failure handling near the relevant code.

## Process boundaries and security

- Keep privileged operations and shared desktop state in `src/main/`. Expose narrow methods through [preload](src/preload/index.ts). The renderer uses `window.desktop`. Keep sandboxing and context isolation enabled and Node integration disabled.
- For IPC changes, update the [shared contracts](src/shared/contracts.ts), [input schemas](src/main/services/policy.ts), main handlers, preload bridge, and affected callers together. Preserve field and error semantics. Validate the sender, frame, origin, and arguments in the main process.
- Clean up subscriptions and background work when their owners close. Cover failure paths as well as successful requests.
- Keep secrets, file contents, and clipboard data out of logs. Use isolated test data and local update feeds for testing.

## Development and verification

- Use pnpm from the repository root. Run `pnpm install --frozen-lockfile` on first setup or after pulling dependency changes. For daily work, run `pnpm dev`.
- Save captured installation, build, and test output under `logs/` (for example, `pnpm build >> logs/build.log 2>&1`). Keep the repository root free of log files.
- Keep renderer-only packages in `devDependencies`. Put packages loaded at runtime by the main process in `dependencies`. Commit dependency changes with `pnpm-lock.yaml`.
- Choose checks that exercise the change. Use `pnpm lint`, `pnpm typecheck`, and `pnpm test` for code changes. Run `pnpm test:e2e` for window, UI, and IPC behavior.
- For bundle changes, run `pnpm build` followed by `pnpm size:check`. For updater changes, follow the two-version test in the README.
- For documentation changes, verify links and script names and run `git diff --check`. Report what ran, what passed, and what remains unverified. An empty test run does not count as a pass.

## Git workflow

- Follow the [branch rules](docs/engineering/git-workflow.md#branches). Use the current branch and worktree by default. Create requested task branches from the verified latest `origin/main` and preserve existing work.
- Review the staged diff. Include relevant documentation. Exclude secrets, signing material, dependencies, caches, generated builds, reports, and reference-only files.
- Once the applicable checks pass, commit only the task's changes locally unless the user asks to skip the commit. Follow the [commit rules](docs/engineering/git-workflow.md#commits). Write English subjects in the form `type(scope): summary` or `type: summary`.
- Follow the [review and merge rules](docs/engineering/git-workflow.md#review-and-merge). Push only with explicit authorization. Never force-push. Treat [release tags and publishing](docs/engineering/git-workflow.md#releases) as separate actions that require explicit approval.
