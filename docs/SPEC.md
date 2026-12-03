# Dyno-Dan v2 — System Specification & Contracts

## 1. Product Vision & Two-Brain Architecture

Dyno-Dan (PulseMorph v2) is a universal, guardrail-protected website optimization engine and drop-in DOM SDK. It adapts layout, visual style, section priority, CTA placement, and motion to visitor context and observed engagement. The v2 architecture replaces the v1 festival demo with a reusable engine, SDK, adapters, and workbench.

### Brain 2: Real-time Contextual Bandit

Brain 2 selects an already verified mutation arm for each visitor in under 2 ms. It runs client-side, requires no server rebuilds, and reads policy weights from a CDN-delivered or locally supplied JSON policy.

The contextual Thompson Sampling bandit:

- Uses anonymous, bucketed visitor context to choose among eligible arms.
- Keeps a visitor’s choice stable for the session with `sessionStorage`.
- Updates arm posteriors from engagement rewards.
- Applies exponential decay so recent outcomes can outweigh stale data.
- Uses safe global priors and cold-start defaults when a context has little or no data.
- Supports injected clock and PRNG dependencies for deterministic tests.
- Never selects an arm that has not passed the Verification Gate.

Policy JSON is versioned and validated at load time. Invalid, missing, or stale policy data falls back to safe defaults; it must not block the base site from rendering.

### Brain 1: Async Mutation Strategist

Brain 1 proposes new mutation plans asynchronously and on demand. It does not participate in the real-time selection path.

The strategist supports:

1. **BYO model endpoint:** an OpenAI-compatible or Ollama endpoint, configured by the user. Credentials remain in memory for the session and must not be persisted to local storage, session storage, policy JSON, telemetry, or logs.
2. **Zero-key fallback:** a deterministic, telemetry-aware local strategist that produces useful plans and plain-English UX insights without a model key or network request.

Each strategist response contains a strict JSON Mutation Plan and a plain-English UX insight. The response must be schema-validated, compiled into a candidate arm, and passed through the Verification Gate before it can enter the active Bandit arm pool or render. Malformed, unsafe, or rejected output is discarded and cannot alter the site.

The strategist may use aggregated, anonymous engagement signals. It must not receive direct identifiers or raw credentials.

### Ownership boundaries

- `src/engine/`: framework-agnostic pure TypeScript for the AST, parser contracts, mutation compilation, bandit, motion governor, contrast calculation, verification, diffing, and snapshots. No React or DOM imports.
- `src/sdk/`: lightweight browser runtime for applying verified arms, tracking engagement, session stickiness, and exporting an embed snippet or policy JSON.
- `src/adapters/`: strategist providers, deterministic fallback strategist, and visitor context helpers.
- `src/ui/`: React workbench for built-in targets, safe Custom HTML mode, persona comparison, cohort simulation, and bandit/strategist inspection.

## 2. Multi-Site Targets & Safe Custom HTML Ingestion

### Built-in targets

The workbench provides three representative targets with distinct content and layouts:

| ID | Display name | Characteristics |
| --- | --- | --- |
| `cloud-saas` | Acme Edge Cloud | Cloud SaaS landing page with hero, features, proof, pricing, and primary CTA. |
| `online-store` | NordCraft Mechanical Store | Product-oriented storefront with gallery, product proof, pricing, and purchase CTA. |
| `motion-studio` | Kinetix 3D & Parallax Studio | Motion-led studio landing page with a locked heavy scene that must remain mounted and intact. |

Each target is represented as a typed `TargetSiteAST`; target-specific content is data, not engine logic.

### Safe Custom HTML Ingestion

Custom HTML input is parsed into typed `SiteSection` nodes using a safe parser. The parser may use `DOMParser` in an adapter or a token parser, but the engine-facing result is plain data. It must never render input by assigning `innerHTML`, using `dangerouslySetInnerHTML`, calling `eval`, or injecting raw HTML.

The parser:

- Extracts recognized semantic sections: `hero`, `features`, `proof`, `pricing`, `gallery`, `cta`, and `locked-scene`.
- Preserves safe text and supported semantic attributes as data; it does not preserve executable markup.
- Allows only safe links: fragment links (`#...`), same-site relative paths (`/...`), and `https:` URLs.
- Rejects or strips `javascript:`, `data:`, `vbscript:`, protocol-relative URLs, event-handler attributes, scripts, and unsupported embedded content.
- Marks heavy or stateful containers as locked. A locked section is not reordered, replaced, or remounted.
- Returns structured parse errors or warnings for unsupported input rather than silently trusting it.

## 3. Visitor Context Vector & Simulated Personas

Context is anonymous and bucketed. No direct identifiers are part of the bandit context.

```ts
export type Region = "RU" | "IN" | "US" | "DE" | "JP";
export type Device = "desktop" | "mobile";
export type TimeBucket = "day" | "night";
export type VisitorType = "new" | "returning";
export type Network = "fast" | "slow";

export interface BanditContext {
  region: Region;
  device: Device;
  timeBucket: TimeBucket;
  visitorType: VisitorType;
  network: Network;
  reducedMotionPref: boolean;
}
```

The comparison personas are fixed presets:

| Persona | Region | Device | Time | Visitor | Network |
| --- | --- | --- | --- | --- | --- |
| User A | RU | desktop | night | new | fast |
| User B | IN | mobile | day | new | slow |
| User C | IN | desktop | day | returning | fast |

Each persona has `reducedMotionPref: boolean`, configurable in the workbench. Users can also set every context field through custom controls.

The Visitor Cohort Simulator runs 50 or 200 simulated visitors. It uses an injectable seed and clock and generates deterministic context and reward outcomes for a given configuration. Segment conversion affinities must differ realistically enough for a suitable arm to outperform others across relevant contexts, allowing posterior updates and convergence to be visible in the workbench. The simulator reports selections, rewards, conversion rate, and posterior changes by context and arm.

## 4. Exact TypeScript Contracts (`src/engine/`)

The following contracts define the public engine boundary. Implementations may add internal helpers but must preserve these exported shapes and semantics.

### Site AST

```ts
export type SectionKind =
  | "hero"
  | "features"
  | "proof"
  | "pricing"
  | "gallery"
  | "cta"
  | "locked-scene";

export interface SafeLink {
  href: string;
  label: string;
}

export interface SiteSection {
  id: string;
  kind: SectionKind;
  heading?: string;
  text?: string;
  links: SafeLink[];
  locked: boolean;
  required?: boolean;
  order: number;
  metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface TargetSiteAST {
  siteId: string;
  title: string;
  sections: SiteSection[];
  primaryCtaId: string;
  source: "builtin" | "custom-html";
  version: number;
}
```

AST validation checks unique section IDs, valid kinds and order values, valid `primaryCtaId`, safe links, and the presence of the required primary CTA section. Locked sections must remain represented and retain their identity.

### Mutation arms and compiler

```ts
export type LayoutMode =
  | "split-hero"
  | "compact-stack"
  | "two-col-fast"
  | "parallax-showcase";

export type CtaPlacement =
  | "hero"
  | "sticky-bottom"
  | "full-width-fast";

export type MotionTier =
  | "full-parallax"
  | "reduced-motion"
  | "static-lite";

export type ThemePalette = Readonly<{
  background: string;
  foreground: string;
  accent: string;
  ctaBackground: string;
  ctaForeground: string;
}>;

export interface MutationVariantArm {
  id: string;
  layoutMode: LayoutMode;
  sectionOrder: string[];
  collapsedIds: string[];
  ctaPlacement: CtaPlacement;
  themePalette: ThemePalette;
  density: "compact" | "comfortable" | "spacious";
  motionTier: MotionTier;
  copyOverrides?: Readonly<Record<string, string>>;
}
```

A mutation plan may only reference section IDs present in the AST. Compilation is deterministic and produces a candidate `MutationVariantArm`; it does not mutate the source AST or DOM. The motion governor may lower the requested motion tier to meet context and performance budgets.

### Bandit policy and operations

```ts
export type ContextKey = string;
export type ArmId = string;

export interface ArmPosterior {
  armId: ArmId;
  alpha: number;
  beta: number;
  updatedAt: number;
}

export interface BanditPolicyState {
  version: number;
  globalPriors: Readonly<Record<ArmId, ArmPosterior>>;
  contextPosteriors: Readonly<
    Record<ContextKey, Readonly<Record<ArmId, ArmPosterior>>>
  >;
  decayFactor: number;
}

export interface BanditDependencies {
  random: () => number;
  now: () => number;
}

export interface RewardEvent {
  context: BanditContext;
  armId: ArmId;
  reward: number;
  timestamp?: number;
}

export interface VariantSelection {
  armId: ArmId;
  contextKey: ContextKey;
  usedGlobalPrior: boolean;
}

export function selectVariantForContext(
  context: BanditContext,
  eligibleArms: readonly MutationVariantArm[],
  state: BanditPolicyState,
  dependencies: BanditDependencies
): VariantSelection;

export function recordReward(
  event: RewardEvent,
  state: BanditPolicyState,
  dependencies: BanditDependencies
): BanditPolicyState;
```

Context keys are generated by a stable canonical encoding of all six context fields. Thompson sampling uses Beta posteriors; `reward` must be in `[0, 1]`. Decay is applied deterministically using timestamps and the configured `decayFactor`. Missing context posteriors inherit safe global priors. If no eligible verified arms exist, selection returns a documented safe-default outcome and must not invent an arm.

### Verification Gate

```ts
export type VerificationCode =
  | "invalid-ast"
  | "missing-primary-cta"
  | "unsafe-link"
  | "insufficient-contrast"
  | "reduced-motion-violation"
  | "performance-budget-exceeded"
  | "invalid-mutation-reference";

export interface VerificationIssue {
  code: VerificationCode;
  message: string;
  sectionId?: string;
  armId?: string;
}

export interface VerificationEnvironment {
  context: BanditContext;
  prefersReducedMotion: boolean;
  performanceTier: "standard" | "constrained";
  surgeMode: boolean;
}

export interface VerificationResult {
  accepted: boolean;
  issues: VerificationIssue[];
  effectiveMotionTier?: MotionTier;
}

export interface VerificationGate {
  verify(
    ast: TargetSiteAST,
    arm: MutationVariantArm,
    environment: VerificationEnvironment
  ): VerificationResult;
}
```

The gate is mandatory for every candidate, including strategist-generated arms, before pool admission or rendering. It checks:

- AST validity and mutation references.
- The required primary CTA’s presence and visibility after the proposed layout.
- Safe link schemes and validated link values.
- WCAG 2.1 contrast: at least `4.5:1` for normal text and `3:1` for large text and qualifying UI boundaries.
- Reduced-motion preference compliance. A visitor who prefers reduced motion must not receive full parallax.
- Slow-network, constrained-performance, and surge-mode complexity and motion-tier budgets. The governor may downgrade motion; the gate rejects candidates that still exceed budget.

### Structural diff and snapshots

```ts
export type StructuralChangeKind =
  | "added"
  | "removed"
  | "moved"
  | "collapsed"
  | "content-changed"
  | "lock-changed";

export interface StructuralChange {
  kind: StructuralChangeKind;
  sectionId: string;
  fromIndex?: number;
  toIndex?: number;
  field?: string;
}

export interface StructuralDiff {
  fromVersion: number;
  toVersion: number;
  changes: StructuralChange[];
}

export function diffAST(
  before: TargetSiteAST,
  after: TargetSiteAST
): StructuralDiff;

export interface Snapshot<T> {
  id: string;
  createdAt: number;
  value: T;
}

export interface SnapshotStore<T> {
  save(value: T): Snapshot<T>;
  get(id: string): Snapshot<T> | undefined;
  latest(): Snapshot<T> | undefined;
  rollback(id: string): T | undefined;
}
```

Snapshots are immutable copies suitable for restoring a previously accepted AST and policy state. Applying an invalid candidate or a failed runtime application triggers rollback to the latest valid snapshot. Structural diffing reports section-level changes and never mutates either input.

## 5. Drop-In SDK Runtime & Exporter (`src/sdk/`)

The SDK is a lightweight browser runtime. It receives a validated policy and a verified selected arm, then applies the arm without replacing site content or remounting stateful elements.

### DOM application behavior

The DOM mutator:

- Applies visual settings through CSS custom properties.
- Applies section order through safe ordering metadata or CSS order where supported.
- Applies motion with `data-dyno-motion` attributes and SDK-owned styles.
- Does not use `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or raw HTML injection.
- Preserves nodes marked `data-dyno-lock`, and never remounts or destroys forms, canvases, videos, or other locked heavy containers.
- Does not reorder locked sections across their protected position.
- Restores prior SDK-owned attributes and styles when stopped or rolled back.

```ts
export interface ApplyVariantResult {
  applied: boolean;
  reason?: string;
}

export interface EngagementEvent {
  type: "cta-visible" | "cta-click" | "section-visible";
  sectionId: string;
  timestamp: number;
}

export interface EngagementTracker {
  start(): void;
  stop(): void;
  subscribe(listener: (event: EngagementEvent) => void): () => void;
}

export interface DynoSDK {
  applyVariant(arm: MutationVariantArm): ApplyVariantResult;
  startTracking(): void;
  stop(): void;
}
```

The engagement tracker observes CTA visibility, CTA clicks, and section visibility using browser observers or a safe fallback. It must disconnect observers and clear timers on `stop()` and on teardown, without stale closures.

Session stickiness stores only the selected arm ID and policy/version metadata in `sessionStorage`; it does not store credentials or direct identifiers. Invalid stored values are ignored and selection resumes from the current policy.

### Exporter

The workbench exports:

1. A one-line `<script>` embed snippet pointing to the configured SDK URL and policy URL.
2. A JSON policy containing the version, eligible verified arms, safe priors/posteriors, and required runtime settings.

Exported policy JSON contains no model credentials, raw telemetry, or unsafe content. The SDK validates the policy before using it and falls back safely if validation fails.

## 6. Test & Verification Plan

Tests are deterministic and cover the engine, adapters, SDK, and user-facing workbench flows. Engine tests run without React or browser globals.

Required coverage:

- **Pure engine:** AST validation, mutation compilation, stable context keys, structural diff, snapshot save/restore/rollback, and malformed input handling.
- **Bandit:** Beta sampling, global cold-start priors, context-specific posteriors, session stickiness behavior, reward bounds, exponential decay, and convergence under seeded cohorts.
- **Motion governor:** reduced-motion enforcement and constrained/slow-network/surge budgets, including safe tier downgrades.
- **Safe HTML parser:** semantic extraction, safe text handling, accepted `#`, `/`, and `https:` links, rejection of unsafe schemes and executable attributes, and locked-scene preservation.
- **Strategist:** deterministic zero-key fallback, strict JSON schema validation, plain-English insight output, and Verification Gate rejection of invalid or unsafe plans.
- **SDK DOM mutator:** CSS property application, section ordering, motion attributes, lock/form/canvas/video preservation, rollback, and cleanup of observers and timers.
- **Workbench integration:** built-in target switching, Custom HTML ingestion, persona comparison, custom context controls, 50/200 visitor cohort simulation, convergence inspection, strategist inspection, and export generation.
- **Repository verification:** before finishing an implementation stage, run:
  - `node ./node_modules/typescript/bin/tsc --noEmit`
  - `node ./node_modules/vitest/vitest.mjs run`
  - `node ./node_modules/vite/bin/vite.js build`