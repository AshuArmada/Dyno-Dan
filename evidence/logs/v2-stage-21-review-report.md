# v2 Stage 21 Review Report

**Command:** `codex exec review --base fc942ce -m gpt-6-luna -c model_reasoning_effort=high`  
**Codex Thread ID:** `01a24a9e-51d3-7af1-a759-e52f6ef972c0`  
**Reviewed Commits:** Stage 19–20 (`ac5f320..9b98177`)

## Findings

- **[P2] `src/sdk/controlPanel.ts:6` — Inline mount positioning:** `:host` CSS fixed the panel to the viewport even for inline `mountControl(el)` callers; separate `:host(.floating)` viewport positioning was needed so `mountControl(el)` renders inline inside its target container.
- **[P2] `server/policyStore.ts:124` — Context-specific pruning:** `PolicyStore.admitArm` omitted `contextKey` when calling `admitVerifiedArms`, causing client and server pool-pruning decisions to diverge under context-specific domination.
- **[P2] `src/sdk/exporter.ts:74-75` — Stop during lazy load:** `openControl()` and `mountControl()` lacked a `if (stopped)` check after `await loadControl()`, allowing `stop()` called mid-load to leave an orphaned panel mounted.

## Additional Review Run

- Initial `codex exec review --base fc942ce` run, Thread `01a24a9c-a6ec-7f93-b0c9-2da2b5151f2c`, caught an untracked `sites/gitify.site.json` reference in pre-existing uncommitted `tests/server/policyStore.test.ts:160`.
