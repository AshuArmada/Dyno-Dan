# AGENTS.md — Engineering Rules for Codex (`Dyno-Dan`)

This repository builds **PulseMorph (Dyno-Dan)**, an autonomous region- and event-driven self-rebuilding web engine with build guardrails and snapshot auto-rollback.

## Core Principles
1. **Clean Separation of Concerns:**
   - `src/engine/` must stay **framework-agnostic pure TypeScript** (no React/DOM imports). It owns the Page AST, rule/compiler logic, WCAG contrast math, guardrail verification gate, diff generator, and snapshot/rollback store.
   - `src/adapters/` owns external signal fetching (e.g., live regional weather/time via Open-Meteo) with deterministic offline fallbacks so the app never breaks offline or under API rate limits.
   - `src/ui/` owns React components for both the live adaptive host site and the split-screen Signal Simulator & Rebuild Inspector.
2. **Safety & Guardrails First:**
   - Never use `dangerouslySetInnerHTML`, `eval`, or unsanitized dynamic HTML injection.
   - Every candidate page rebuild MUST pass the Verification Gate (AST validity, required primary CTA present, mathematical WCAG contrast check, and complexity budget under surge mode) before promotion. Failed builds must auto-rollback to the last healthy snapshot and record the rejection reason.
3. **Deterministic & Testable:**
   - All timers (e.g., autonomous drift loop) must clean up reliably on unmount/stop with no stale closures or race conditions.
   - Every compiler rule, guardrail check, and rollback transition must have automated unit/integration test coverage in `tests/`.
4. **Code & Repo Hygiene:**
   - Preserve existing `LICENSE` (Apache-2.0) and never commit `node_modules/`, `dist/`, `.env*`, or temporary files.
   - Keep functions focused, strongly typed (TypeScript `strict: true`), and free of unused code or dead imports.

## Verification Commands
Before finishing any implementation stage, run:
- `npm test` (unit & integration tests)
- `npm run build` (TypeScript check + production bundle)
- `npm run lint` (when configured)

## Evidence Pack Discipline
- Each SDLC stage uses an intentional Codex sandbox (`read-only` for design/review, `workspace-write` for implementation/tests) and deliberate model + reasoning-effort selection (`high` for architecture, core invariants, and security review; `medium` for UI/adapters/tests; `low` for docs/CI/polish).
