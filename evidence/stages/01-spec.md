# Stage 1 — Discovery, System Spec & AST Contract

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only`
- **Codex Thread ID:** `01a23b82-cae6-7771-9f7a-12af8bf8e2fb`
- **Raw Log Reference:** `evidence/logs/raw/stage-01-spec.jsonl` (gitignored raw JSONL)
- **Token Usage (from JSONL):** `input_tokens: 81894`, `cached_input_tokens: 67968`, `output_tokens: 5953`, `reasoning_output_tokens: 936`

## Why This Model & Reasoning Effort
Stage 1 establishes cross-cutting invariants before any code is written: the Page AST schema, deterministic compiler rules, WCAG 2.1 relative-luminance contrast math, surge complexity budgets (24 normal / 12 surge), and snapshot/rollback semantics. Using `high` reasoning effort inside a `read-only` sandbox ensures thorough architectural alignment with `AGENTS.md` without premature file mutations.

## Deliverable Produced
- [docs/SPEC.md](../../docs/SPEC.md) (435 lines) covering:
  - Split-screen product architecture (Live Host Page + Signal Simulator & Rebuild Inspector)
  - Strict separation of concerns (`src/engine/`, `src/adapters/`, `src/ui/`, `tests/`)
  - Region presets (`tokyo`, `mumbai`, `london`, `new-york`, `berlin`) + Open-Meteo & offline fallback contract
  - Typed `PageAST`, `SectionNode`, `DesignTokens`, `LocalizationData`, `RebuildAuditEntry`, and `BuildSnapshot`
  - Ordered Verification Gate (`invalid-ast`, `missing-primary-cta`, `insufficient-contrast`, `complexity-budget-exceeded`)
  - Unit & integration test plan for Stage 4
