# Dyno-Dan

One script tag; each visitor gets a layout, colours, and motion suited to their region, season, device, and networkâ€”and a math-based safety gate makes sure no change ever breaks the page.

Dyno-Dan is a drop-in DOM SDK, autonomous optimization engine, and React workbench for site owners, frontend engineers, and growth teams who want per-visitor adaptation with a guardrail-checked live bandit and a 10% baseline holdout.

## Branch & PR workflow

The local Git hook blocks direct `git push` attempts to `main` after `core.hooksPath=.githooks` is configured. `npm install` configures it automatically in a regular Git checkout. Server-side enforcement requires enabling GitHub Branch Protection with [.github/branch-protection-main.json](.github/branch-protection-main.json), using `gh api` or GitHub Settings → Branches.

## The problem it solves

Most websites treat a Diwali shopper on a slow phone at 9 pm the same as a commuter on a fast desktop at 10 am. When teams try to fix that with hand-built A/B tests or AI-generated tweaks, a bad variant can quietly hide the main button, drop text below readable contrast, or ship heavy animation to slow devices.

| Without Dyno-Dan | With Dyno-Dan |
| --- | --- |
| Every visitor gets the same fixed layout, palette, and motion. | Adapts layout, colors, section order, CTA placement, and motion per visitor context. |
| Experiments can hide the primary CTA or drop text contrast. | Every variant passes a mathematical Verification Gate (`>= 4.5:1` contrast, CTA visible, safe links, motion budget) before rendering. |
| Heavy animations hit slow networks and reduced-motion users. | A 3-tier Motion Governor downgrades to `reduced-motion` or `static-lite` automatically. |
| Stateful forms, videos, and canvases can break on re-render. | Elements marked `data-dyno-lock` stay mounted and untouched. |

## Target demo integration (Gitify)

Dyno-Dan integrates with **Gitify** (an interactive Git & GitHub visual learning app), configured in [sites/gitify.site.json](sites/gitify.site.json). Use the local Gitify target with `npm run dev`, or set `VITE_GITIFY_URL` / `?gitify=...` to target a deployed Gitify URL.

- Run `npm run dev` to use the local Gitify target.
- Set `VITE_GITIFY_URL` or pass `?gitify=...` to use a deployed Gitify URL.

## 3-step SDK quickstart

Build the SDK bundles first (`npm run build:sdk`), then add Dyno-Dan to any HTML page in three steps:

### 1. Add the script tag

```html
<script
  src="https://your-host.example/dyno-sdk.global.js"
  data-dyno-policy="https://your-host.example/api/policy?siteId=gitify"
  data-dyno-site="gitify"
  data-dyno-global="DynoDan"
></script>
```

| Attribute | Required | Description |
| --- | --- | --- |
| `data-dyno-policy` | Yes (for auto-boot) | Policy endpoint URL. When present on the script tag, the SDK auto-boots immediately on load. Without it, call `window.DynoDanSDK.bootDynoFromScript()` manually. |
| `data-dyno-site` | Recommended | Site ID matching your server site definition (e.g. `gitify`). |
| `data-dyno-global` | Optional | Name of the global handle attached to `window` (default: `DynoDan`). |
| `data-dyno-control` | Optional | Set to `"off"` to disable lazy loading of the on-site control panel (`dyno-control.global.js`). |

Optional: paste the output of `buildAntiFlickerSnippet(1500)` into `<head>` if you prefer a brief initial hide until `[data-dyno-layout]` is applied (falls back after the timeout).

### 2. Mark up your DOM

The SDK only touches elements you explicitly annotate:

```html
<section data-dyno-section="hero" data-dyno-kind="hero">
  <h1>Version Control Made Visual</h1>
  <a href="#start" data-dyno-cta="true">Start Exploring</a>
</section>

<section data-dyno-section="features" data-dyno-kind="features">
  <h2>Why Learn Git Visually?</h2>
</section>

<section data-dyno-section="tour" data-dyno-kind="locked-scene" data-dyno-lock="true">
  <!-- Never reordered, collapsed, or remounted (forms, canvases, videos). -->
</section>
```

- `data-dyno-section` â€” unique section ID referenced by variant `sectionOrder` / `collapsedIds`.
- `data-dyno-kind` â€” semantic role (`hero`, `features`, `proof`, `pricing`, `cta`, `gallery`, or `locked-scene`).
- `data-dyno-cta` â€” marks the primary call-to-action that the Verification Gate guarantees stays visible.
- `data-dyno-lock` â€” protects stateful or heavy elements (`<form>`, `<canvas>`, `<video>`) from mutation or remounting.

### 3. Define your site JSON for the server

Create a site definition file modeled on [sites/gitify.site.json](sites/gitify.site.json) and pass its path via `DYNO_SITES_FILE`:

```json
{
  "sites": [
    {
      "siteId": "gitify",
      "ast": {
        "siteId": "gitify",
        "title": "Gitify â€” Interactive Git & GitHub Visual Learning Tool",
        "source": "custom-html",
        "version": 1,
        "primaryCtaId": "gitify-cta",
        "sections": [
          { "id": "gitify-hero", "kind": "hero", "heading": "Version Control Made Visual", "links": [], "locked": false, "order": 0 },
          { "id": "gitify-cta", "kind": "cta", "heading": "Ready to start?", "links": [], "locked": false, "order": 1, "required": true }
        ]
      },
      "arms": [
        {
          "id": "gitify-baseline",
          "layoutMode": "split-hero",
          "sectionOrder": ["gitify-hero", "gitify-cta"],
          "collapsedIds": [],
          "ctaPlacement": "hero",
          "themePalette": { "background": "#0b1020", "foreground": "#f8fafc", "accent": "#38bdf8", "ctaBackground": "#38bdf8", "ctaForeground": "#0b1020" },
          "density": "comfortable",
          "motionTier": "reduced-motion"
        }
      ]
    }
  ]
}
```

## How it works

### Two-Brain architecture

- **Brain 2 â€” real-time selection (`src/engine/bandit.ts`):** A contextual Thompson Sampling bandit selects among verified variants using anonymous, bucketed context (`region | device | timeBucket | visitorType | network | reducedMotionPref`). It supports session stickiness, Beta `(Î±, Î²)` posteriors, exponential decay, safe global priors, and injectable PRNGs/clocks for deterministic tests.
- **Brain 1 â€” async strategy (`src/adapters/llmStrategist.ts`):** Proposes new variants outside the real-time path using OpenAI, Google Gemini, Anthropic Claude, OpenRouter, Groq, local Ollama, **in-browser WebGPU SLM in the Workbench app (`@mlc-ai/web-llm`, default `Llama-3.2-1B-Instruct-q4f16_1-MLC`, compact prompt)**, custom OpenAI-compatible endpoints, or a zero-key deterministic fallback. API keys and admin tokens stay strictly in memory. When an in-browser SLM fails or is unavailable, the UI displays the exact `fallbackReason`.

### Verification Gate (`src/engine/verification.ts`)

Every candidateâ€”starter, genetically bred, or LLM-generatedâ€”must pass:

1. Valid AST and mutation arm shape.
2. Required primary CTA present and visible.
3. Mathematical WCAG 2.1 contrast (`>= 4.5:1` for text).
4. Safe link / XSS validation (`#`, `/`, `https:` only; zero `innerHTML`, `dangerouslySetInnerHTML`, or `eval`).
5. 3-tier Motion & Parallax Governor (`full-parallax`, `reduced-motion`, `static-lite`) respecting `prefers-reduced-motion`, slow networks, constrained devices, and surge mode.

### Measurement & holdout

SDK runtime selection defaults to a `10%` baseline holdout (`holdoutRate`, clamped `0â€“0.5`; the pure bandit selector defaults to `0`). Policy insights compute absolute lift (`Î”` in percentage points), relative lift, a two-proportion z-test with two-sided p-value, and require at least 10 observations per arm before claiming 95% confidence.

### Privacy & security

Only coarse context buckets are read. Custom HTML is parsed into typed AST nodes without `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or raw HTML injection. Admin tokens and LLM API keys are never written to `localStorage`, `sessionStorage`, cookies, or policy snapshots.

## API & options reference

When auto-booted via `data-dyno-policy`, the runtime handle is attached to `window.DynoDan` (or `data-dyno-global`). You can also call `window.DynoDanSDK.bootDynoFromScript(options)` directly.

### `BootDynoOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `siteId` | `string` | `data-dyno-site` | Target site ID. |
| `policyUrl` | `string` | `data-dyno-policy` | Remote policy endpoint. Falls back to local state if unreachable. |
| `rewardUrl` | `string` | Derived from `policyUrl` | Endpoint for `POST /api/reward`. |
| `root` | `HTMLElement` | `document.body` | Root container scanned for `data-dyno-*` attributes. |
| `holdoutRate` | `number` | `0.1` | Share of new sessions pinned to baseline (`0` to `0.5`). |
| `controlEnabled` | `boolean` | `true` | Allow lazy-loading `dyno-control.global.js`. |
| `controlUrl` | `string` | Same dir as SDK | Override URL for the lazy control panel bundle. |
| `allowSimulationParams` | `boolean` | `true` | Parse allow-listed `dyno_*` URL overrides. |
| `simulatedNow` | `number` | `Date.now()` | Epoch ms override for regional-event resolution. |
| `onGoal` | `(event) => void` | â€” | Callback fired when `trackGoal()` records a conversion. |

### Returned handle (`BootDynoResult`)

| Property / Method | Returns | Description |
| --- | --- | --- |
| `applied` | `boolean` | Whether a verified variant is currently applied to the DOM. |
| `armId` | `string \| undefined` | Active variant ID. |
| `context` | `BanditContext & { timeZone }` | Resolved coarse visitor context. |
| `trackGoal(name, value?)` | `boolean` | Records one conversion reward for the active arm (deduplicated per session). |
| `openControl(target?)` | `Promise<void>` | Lazy-loads and opens the Shadow DOM control panel. |
| `mountControl(container)` | `Promise<() => void>` | Mounts the control panel into a specific DOM element; returns cleanup fn. |
| `closeControl()` | `void` | Closes the control panel and clears in-memory state. |
| `exitSimulation()` | `void` | Clears the simulated sticky slot and reloads without `dyno_*` params. |
| `stop()` | `void` | Stops engagement tracking, cleans up control UI, and restores original DOM. |

### Related exports

- `generateEmbedSnippet({ targetSiteId, sdkUrl?, policyUrl?, baseUrl?, globalName? })` â€” returns the `<script>` tag above.
- `buildAntiFlickerSnippet(timeoutMs = 1500)` â€” returns an inline `<head>` hide/reveal snippet.
- `createDynoSDK({ root, ast, environment, debug?, onEvent? })` â€” lower-level programmatic API without remote policy sync.
- `exportPolicyJSON(policy, eligibleArms, targetSiteId)` â€” exports sanitized policy JSON.

## Simulation URL parameters

Append any of these allow-listed query params to a Dyno-Dan-enabled page (such as Gitify) to preview how it adapts without affecting regular session stickiness:

| Parameter | Example values | Effect |
| --- | --- | --- |
| `dyno_region` | `IN`, `US`, `JP`, `DE`, `RU` | Overrides detected visitor region. |
| `dyno_date` | `2026-10-18` | Overrides wall date for illustrative regional presets. |
| `dyno_time` | `21:00` | Overrides wall time (`day` / `night` bucket). |
| `dyno_device` | `desktop`, `mobile` | Forces device tier. |
| `dyno_network` | `fast`, `slow` | Forces network budget. |
| `dyno_motion` | `motion`, `reduced` | Forces reduced-motion preference. |
| `dyno_control` | `1` | Auto-opens the lazy Shadow DOM control panel. |
| `dyno_debug` | `1` | Logs SDK lifecycle events to `console.debug`. |

## Server configuration & Docker

Run `npm run server` to build and start the shared Node policy/reward server on `http://localhost:8787`.

| Environment variable | Purpose |
| --- | --- |
| `DYNO_ADMIN_SECRET` | Authorizes admin endpoints (`/api/arms/admit`, `/api/reset`, full posterior view). |
| `DYNO_TOKEN_SECRET` | Signs per-site session tokens. |
| `DYNO_ALLOWED_ORIGINS` | Comma-separated CORS allowlist (e.g. `http://localhost:5173`). |
| `DYNO_SITES_FILE` | Path to validated site definitions JSON (e.g. `sites/gitify.site.json`). |
| `DYNO_TRUST_PROXY` | Enable proxy header handling for rate limiting. |
| `DYNO_TRUSTED_HOPS` | Number of trusted proxy hops. |

```bash
docker build -t dyno-dan .
docker run --rm -p 8787:8787 -v dyno-data:/app/server/data \
  -e DYNO_TOKEN_SECRET=change-me \
  -e DYNO_ADMIN_SECRET=change-me \
  -e DYNO_ALLOWED_ORIGINS=http://localhost:8787 \
  dyno-dan
```

GitHub Pages can host the static workbench and built SDK files, but cannot host the shared reward API; point `data-dyno-policy` at an external Node server or let the SDK fall back locally.

## Limitations & maturity

- **Bundle sizes (current build):** `dist/dyno-sdk.global.js` is **255.9 KB**, `dist/dyno-control.global.js` is **250.8 KB** (lazy-loaded only when opened; `@mlc-ai/web-llm` is externalized from the control IIFE and code-split in the Vite app into a lazy chunk). `dist/server.mjs` is **207.3 KB**.
- **Verification:** `15` Vitest test files (**`137` tests** passing) with TypeScript `strict: true`.
- **Single-instance persistence:** The Node server persists policies to a local JSON file. It is designed for single-instance demos/deployments, not multi-replica horizontal scaling.
- **Packaging:** Both the root package (`"private": true`, `0.1.0`) and `@dyno-dan/guardrails` (`packages/guardrails/`) are currently **unpublished** to npm/CDNs. Build locally with `npm run build:sdk` or `npm run build:guardrails`.
- **Latency claims:** Bandit selection runs in memory with zero network calls and displays live `performance.now()` timings in the Workbench; there is no standalone cross-device benchmark suite yet.
- **Presets & model defaults:** Regional presets are illustrative calendar labels resolved in the visitor's timezone (never claims about identity or culture). Default provider model names (e.g. `gpt-4o-mini`, `gemini-2.5-flash`, `claude-sonnet-4-20250514`) are point-in-time defaults; override them via `LLMConfig.model`, the Control Panel, `resolveProviderPresets()`, or `globalThis.__DYNO_LLM_PRESETS__`.
- **Browser SLM:** `@mlc-ai/web-llm` runs inside the **Workbench app** via a lazy **6.1 MB (2.1 MB gzip)** chunk and downloads quantized weights (~880 MB for `Llama-3.2-1B-Instruct-q4f16_1-MLC`) on first use in WebGPU browsers. It is intentionally **excluded** from the standalone on-site `dyno-control.global.js` bundle (`250.8 KB`) and hidden from its provider dropdown.

## Repository layout

- `src/engine/` â€” framework-agnostic TypeScript (AST/parser, mutator, bandit, motion governor, contrast, verification, diffs, snapshots).
- `src/sdk/` â€” browser runtime, engagement observer, session stickiness, simulation overrides, and embed/policy exporter.
- `src/adapters/` â€” LLM strategist providers, in-browser WebLLM SLM adapter, deterministic fallback, and context signals.
- `src/ui/` â€” React Intro page (Lighting Desk, Rig plot, and Beta Curve Race) and Live Workbench.
- `server/` â€” decoupled Node HTTP policy/reward server and token signing.
- `sites/` â€” example site definitions ([sites/gitify.site.json](sites/gitify.site.json)).
- `tests/` â€” deterministic unit and integration test suites.

## Local development

```bash
npm install
npm run dev           # Vite dev server (Intro + Workbench)
npm run typecheck     # tsc --noEmit
npm test              # vitest run (137 tests)
npm run build         # tsc -b && vite build
npm run build:sdk     # builds dist/dyno-sdk.global.js & dist/dyno-control.global.js
npm run build:server  # builds dist/server.mjs
npm run build:guardrails
npm run server        # builds and serves backend + dist/ on http://localhost:8787
```

See [EVIDENCE_PACK.md](EVIDENCE_PACK.md) and [docs/architecture.svg](docs/architecture.svg) for historical stage verification notes.

## License

Licensed under the [Apache-2.0 License](LICENSE).
