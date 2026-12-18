# Stage 45 — PR Only Repository Guardrails

## Scope

Added repository guardrails requiring pull requests for changes to `main`: a `.githooks/pre-push` hook and installer, `package.json` `prepare` setup, CODEOWNERS, a pull request template, a main branch protection API schema, README documentation, and repository regression coverage in `tests/repo/prProtection.test.ts`.

## Implementation record

- **Stage:** `v2-45`
- **Codex Thread ID:** `01a287b0-9df4-7853-94a6-12fb425c3850`
- **Model / effort:** `gpt-6-luna` / `medium`
- **Sandbox:** `workspace-write`
- **Commit:** pending commit

Follow-up review found a workflow conflict in `.github/workflows/sync-global-events.yml`; see `v2-45a` and `v2-45b` below. The hook installer invokes `git` directly with `spawnSync`, without enabling a shell.

## Follow-up stages

- **`v2-45a` — Independent review:** `codex exec review --uncommitted`; Thread `01a287b5-a8d2-7140-80ba-d07845427ae4`; `gpt-6-luna`, `high`, `read-only (review)`. The review caught a `[P2]` issue: the global events sync workflow pushed directly to `main`, conflicting with the pre-push hook and PR-only branch protection. See [review report](../logs/v2-stage-45-review-report.md).
- **`v2-45b` — Review fixes and API schema completeness:** Updated the workflow to push to `chore/sync-global-events`, grant `pull-requests: write`, and run `gh pr create`; added `"restrictions": null` to `.github/branch-protection-main.json`; updated `tests/repo/prProtection.test.ts`. Thread `01a287b7-ac92-7101-a4db-6e9ec5285997`; `gpt-6-luna`, `medium`, `workspace-write`. Commit: pending commit.

## Verification

Requested verification: `node scripts/install-git-hooks.mjs` and `node ./node_modules/typescript/bin/tsc --noEmit`.