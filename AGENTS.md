# AGENTS.md — Engineering Rules for Codex (`Dyno-Dan v2`)

This repository builds **Dyno-Dan (PulseMorph v2)**, a guardrail-protected, Two-Brain autonomous website optimization engine & drop-in DOM SDK that adapts layout, visual style, section priority, CTA placement, and motion/parallax tiers on **any target website** using a `< 2 ms` **Contextual Thompson Sampling Bandit** paired with an async **LLM Mutation Strategist**.

## Core Principles
1. **Clean Separation of Concerns:**
   - `src/engine/` must stay **framework-agnostic pure TypeScript** (no React/DOM imports). It owns:
     - Target Site AST & safe custom-HTML-to-AST parser (`siteAst.ts`)
     - Layout/Style/CTA/Motion Mutation Compiler & 3-Tier Motion/Parallax Governor (`mutator.ts`)
     - Contextual Thompson Sampling Bandit with session stickiness, decay & safe priors (`bandit.ts`)
     - Mathematical WCAG 2.1 contrast & Verification Gate (`contrast.ts`, `verification.ts`)
     - AST Diffing & Snapshot/Rollback Store (`diff.ts`, `snapshots.ts`)
   - `src/sdk/` owns the portable browser runtime (`applyVariantToDOM`, engagement observer, `sessionStorage` stickiness, and embeddable `<script>` / JSON exporter) with zero heavy dependencies.
   - `src/adapters/` owns the Two-Brain LLM Mutation Strategist (`llmStrategist.ts`: optional BYO OpenAI-compatible/Ollama endpoint + zero-key telemetry-aware fallback strategist) and regional/device context helpers (`contextSignals.ts`).
   - `src/ui/` owns the React Multi-Site & Custom-HTML Live Workbench (3 target site archetypes: Cloud SaaS, Online Store, Motion/Parallax Studio + Custom HTML mode + Visitor Persona & Cohort Simulator + Bandit ML & AI Strategist Inspector).
   - `server/` owns the decoupled HTTP policy/reward server, signed session tokens, CORS and same-origin checks, proxy-aware rate limiting, and `DYNO_SITES_FILE` validation. It has zero React, DOM, or `src/sdk/` dependencies.
2. **Safety & Guardrails First:**
   - **Never** use `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or raw HTML injection anywhere—including when parsing user-pasted custom HTML. Parse custom HTML safely into typed `SiteSection` nodes (`DOMParser` / token parser allowing only safe tags/text and safe `#` / `/` / `https:` links).
   - Never remount or destroy stateful/heavy containers (`data-dyno-lock`, `<form>`, `<canvas>`, `<video>`).
   - Every candidate variant (including LLM-generated variants) MUST pass the Verification Gate (AST validity, required primary CTA present, mathematical WCAG 2.1 contrast, `prefers-reduced-motion` / performance-tier compliance, and safe link/XSS validation) before entering the active Bandit pool or rendering.
3. **Deterministic & Testable:**
   - The Contextual Bandit and Cohort Simulator must support injectable PRNG seeds/clocks so tests are 100% deterministic.
   - Clean up all timers/observers reliably on unmount/stop with no stale closures.
   - Cover core engine, bandit learning, motion governor, safe HTML parser, LLM strategist fallback, SDK DOM applier, and UI flows in `tests/`.
4. **Code & Repo Hygiene:**
   - Preserve existing `LICENSE` (Apache-2.0) and never commit `node_modules/`, `dist/`, `.env*`, or unused legacy files.
   - TypeScript `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.

## Verification Commands
Before finishing any implementation stage, run:
- `node ./node_modules/typescript/bin/tsc --noEmit`
- `node ./node_modules/vitest/vitest.mjs run`
- `node ./node_modules/vite/bin/vite.js build`
- `npm run build:sdk`
- `npm run build:server`

Deployment additions: `npm run build:sdk` produces `dist/dyno-sdk.global.js`; the Node server signs per-site session tokens and reads the deployment settings documented in README.md. Regional event presets are illustrative and timezone-localized. GitHub Pages is a static fallback and does not host the shared reward API.
