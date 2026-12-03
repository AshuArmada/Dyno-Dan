# PulseMorph (Dyno-Dan) — System Specification

**Stage:** 1 — Discovery, System Spec & AST Contract  
**Product:** Live Event, Festival & Ticketing Portal  
**Status:** Design contract for implementation

## 1. Product Overview & Live-Demo Value

PulseMorph is a ticketing portal that recompiles its page structure, component priority, localization, and visual tokens when regional conditions or event signals change. Each candidate rebuild passes a Verification Gate before promotion. If it fails, the engine rejects it and restores the last healthy snapshot.

The live demo has two connected views:

- **Live Host Page:** A festival and ticketing page rendered from the currently promoted Page AST. Its sections, order, visibility, locale, currency, units, and visual treatment reflect the active signals.
- **Signal Simulator & Rebuild Inspector:** A split-screen control panel for choosing a region, injecting an event, starting or stopping autonomous drift, and triggering a deliberate bad mutation. The inspector shows the current signals, build number, accepted or rejected result, audit history, and structural diff from the previous build.

A region or event change requests a deterministic rebuild. The UI displays only a promoted, verified build; rejected candidates are visible in the audit trail and do not replace the last healthy page.

## 2. Tech Stack & Directory Layout

- **Vite**, **React**, and **TypeScript** with `strict: true`.
- **Vitest** for unit and integration tests.
- `src/engine/` contains pure, framework-agnostic TypeScript. It owns the AST, compiler rules, WCAG calculations, verification gate, diff generation, and snapshot/rollback store. It must not import React or browser DOM APIs.
- `src/adapters/` contains external signal fetching and deterministic offline fallbacks.
- `src/ui/` contains the React live host page and the Signal Simulator & Rebuild Inspector.
- `tests/` contains unit and integration coverage for compiler rules, guardrails, rollback, adapters, and UI-driven rebuild flows.

```text
src/
  engine/
    ast.ts
    compiler.ts
    rules.ts
    contrast.ts
    verification.ts
    diff.ts
    snapshots.ts
    signals.ts
  adapters/
    openMeteo.ts
    regionPresets.ts
    fallbackSignals.ts
  ui/
    App.tsx
    HostPage.tsx
    SignalSimulator.tsx
    RebuildInspector.tsx
    components/
tests/
  engine/
  adapters/
  integration/
  ui/
```

The paths are a proposed initial layout; modules may be grouped differently while preserving these ownership boundaries. Rendering must use ordinary typed React components and text nodes. Do not use `dangerouslySetInnerHTML`, `eval`, or unsanitized dynamic HTML injection.

## 3. Signal Schema

### Region presets

The initial region selector contains Tokyo, Mumbai, London, New York, and Berlin. Each preset provides stable coordinates and locale metadata. Local time is derived using the preset’s IANA timezone.

| Region ID | Display name | Coordinates | Timezone | Locale | Currency | Temperature |
| --- | --- | --- | --- | --- | --- | --- |
| `tokyo` | Tokyo | 35.6762, 139.6503 | `Asia/Tokyo` | `ja-JP` | `JPY` | `celsius` |
| `mumbai` | Mumbai | 19.0760, 72.8777 | `Asia/Kolkata` | `en-IN` | `INR` | `celsius` |
| `london` | London | 51.5072, -0.1276 | `Europe/London` | `en-GB` | `GBP` | `celsius` |
| `new-york` | New York | 40.7128, -74.0060 | `America/New_York` | `en-US` | `USD` | `fahrenheit` |
| `berlin` | Berlin | 52.5200, 13.4050 | `Europe/Berlin` | `de-DE` | `EUR` | `celsius` |

### Signal types

```ts
export type RegionId =
  | "tokyo"
  | "mumbai"
  | "london"
  | "new-york"
  | "berlin";

export type EventType =
  | "normal-ops"
  | "flash-drop"
  | "severe-weather-alert"
  | "traffic-surge"
  | "regional-holiday";

export type TemperatureUnit = "celsius" | "fahrenheit";
export type SignalSource = "live" | "offline-fallback" | "simulated";

export interface RegionPreset {
  id: RegionId;
  name: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  locale: string;
  currency: "JPY" | "INR" | "GBP" | "USD" | "EUR";
  temperatureUnit: TemperatureUnit;
}

export interface WeatherSignal {
  observedAt: string;
  temperatureC: number;
  apparentTemperatureC: number;
  relativeHumidityPercent: number;
  precipitationMm: number;
  precipitationProbabilityPercent: number;
  weatherCode: number;
  windSpeedKph: number;
  windGustKph: number;
  isDay: boolean;
}

export interface RegionalSignal {
  regionId: RegionId;
  source: SignalSource;
  fetchedAt: string;
  localTime: string;
  weather: WeatherSignal;
}

export interface EventSignal {
  type: EventType;
  activatedAt: string;
  /** Optional event-specific value, such as a drop label or holiday name. */
  label?: string;
}

export interface DriftTickState {
  enabled: boolean;
  tickIndex: number;
  intervalMs: number;
  startedAt?: string;
  lastTickAt?: string;
  seed: number;
}

export type FaultType =
  | "remove-primary-cta"
  | "break-contrast"
  | "invalidate-ast"
  | "exceed-complexity-budget";

export interface FaultInjection {
  type: FaultType;
  requestedAt: string;
}

export interface BuildSignals {
  regional: RegionalSignal;
  event: EventSignal;
  drift: DriftTickState;
  fault?: FaultInjection;
}
```

The weather adapter requests Open‑Meteo current conditions for temperature, apparent temperature, relative humidity, precipitation, precipitation probability, weather code, wind speed, wind gusts, and day/night status. The adapter supplies the region’s timezone and converts timestamps to `localTime`. Open‑Meteo exposes these current-condition fields and timezone settings in its [Weather Forecast API documentation](https://open-meteo.com/en/docs).

If the request fails, times out, or returns invalid data, the adapter returns deterministic per-region fallback weather with `source: "offline-fallback"`. Fallback values are fixed by region; tests may inject a fixed clock for reproducible timestamps. No rebuild may depend on a successful network request.

`EventSignal` is a single active event. `normal-ops` is the baseline; the other four types are explicit simulator triggers. `regional-holiday` is injected with an optional label and does not require a live holiday service.

When drift is enabled, the controller advances `tickIndex` at `intervalMs` and derives simulated changes from `seed` plus `tickIndex`. The same seed and starting signals must produce the same sequence. Stopping drift or unmounting its controller must clear its timer.

## 4. Page AST Contract

The AST is data, not markup. `SectionContent` carries typed presentation data and localization keys; it cannot contain raw HTML. The engine compiles a fresh candidate AST from base content and signals, then sends that candidate through the Verification Gate.

```ts
export type HexColor = `#${string}`;

export type SectionKind =
  | "status-banner"
  | "hero"
  | "countdown"
  | "event-lineup"
  | "ticket-inventory"
  | "primary-cta"
  | "weather-advisory"
  | "travel-checklist"
  | "venue-info"
  | "regional-highlights"
  | "promotions"
  | "support";

export type LayoutSlot =
  | "alert"
  | "hero"
  | "primary"
  | "secondary"
  | "footer";

export type SectionVisibility = "visible" | "collapsed" | "hidden";
export type MotionPreference = "full" | "reduced";

export interface CallToAction {
  id: string;
  labelKey: string;
  /** A same-origin path beginning with `/`; external URLs are not valid CTA targets. */
  href: string;
}

export interface SectionContent {
  headingKey: string;
  bodyKey?: string;
  ctas?: CallToAction[];
  /** Optional stable content identifier, never an HTML string. */
  contentKey?: string;
}

export interface SectionNode {
  id: string;
  kind: SectionKind;
  slot: LayoutSlot;
  /** Lower values have higher priority; ties are resolved by id, ascending. */
  priority: number;
  visibility: SectionVisibility;
  /** `collapsed` renders a compact summary; `hidden` is omitted from the page. */
  content: SectionContent;
  /** Non-negative integer used by the complexity budget. */
  complexityWeight: number;
  motion: MotionPreference;
}

export interface DesignTokens {
  colorScheme: "light" | "dark";
  colorSchemeReason: "day" | "night" | "event" | "weather" | "surge";
  pageBackground: HexColor;
  surfaceBackground: HexColor;
  primaryText: HexColor;
  secondaryText: HexColor;
  primaryActionBackground: HexColor;
  primaryActionText: HexColor;
  alertBackground: HexColor;
  alertText: HexColor;
  fontFamily: string;
  baseFontSizePx: number;
  density: "comfortable" | "compact";
  motion: MotionPreference;
}

export interface LocalizationData {
  locale: string;
  currency: "JPY" | "INR" | "GBP" | "USD" | "EUR";
  temperatureUnit: TemperatureUnit;
  strings: Readonly<Record<string, string>>;
  /** IANA timezone used for local event and support-time display. */
  timeZone: string;
}

export interface PageAST {
  schemaVersion: 1;
  pageId: "dyno-dan-live";
  buildId: string;
  createdAt: string;
  regionId: RegionId;
  eventType: EventType;
  primaryCtaId: string;
  sections: SectionNode[];
  designTokens: DesignTokens;
  localization: LocalizationData;
}

export type AuditOutcome = "promoted" | "rejected" | "rolled-back";

export type RejectionCode =
  | "invalid-ast"
  | "missing-primary-cta"
  | "insufficient-contrast"
  | "complexity-budget-exceeded"
  | "compiler-error";

export interface RebuildAuditEntry {
  id: string;
  timestamp: string;
  candidateBuildId: string;
  previousHealthyBuildId?: string;
  outcome: AuditOutcome;
  reasonCode?: RejectionCode;
  reason: string;
  signalSummary: {
    regionId: RegionId;
    eventType: EventType;
    driftTickIndex: number;
  };
  diffSummary: {
    addedSectionIds: string[];
    removedSectionIds: string[];
    changedSectionIds: string[];
    reorderedSectionIds: string[];
  };
}

export interface BuildSnapshot {
  buildId: string;
  buildNumber: number;
  createdAt: string;
  page: PageAST;
  signals: BuildSignals;
  /** True only for the currently promoted healthy snapshot. */
  healthy: boolean;
}
```

`buildId` is unique within the session. `buildNumber` increases for every candidate, including rejected candidates. A snapshot is created for a promoted build; rejected candidates are represented in the audit log and do not become healthy snapshots. The snapshot store retains an ordered history and identifies the most recent healthy snapshot for rollback.

## 5. Deterministic Compiler Rules

The compiler accepts a base page, a complete `BuildSignals` value, and deterministic build metadata such as `createdAt` and the next build number. It produces the same candidate AST for the same inputs.

### Layout ordering and section visibility

- Sort visible and collapsed sections by `slot` order: `alert`, `hero`, `primary`, `secondary`, `footer`; within a slot sort by `priority` ascending, then `id` ascending. `hidden` sections do not render.
- **Normal Ops:** Show hero, lineup, ticket inventory, primary CTA, venue information, regional highlights, promotions, and support. Use comfortable density and the base priority order.
- **Flash Drop:** Promote countdown and ticket inventory into the `primary` slot, with countdown before inventory and CTA. Keep the primary CTA visible. Collapse regional highlights and promotions to reduce distraction.
- **Severe Weather Alert:** Promote the status banner and weather advisory to `alert`, then place travel checklist in `primary` ahead of the hero. Collapse promotions. Set motion to reduced and use alert tokens. The primary ticket CTA remains visible with the latest venue or event status available in the page.
- **Traffic Surge:** Promote ticket inventory and CTA, collapse promotions and secondary editorial sections, use compact density and reduced motion, and apply the surge complexity budget.
- **Regional Holiday:** Promote regional highlights and the holiday-labeled hero content. Keep ticket purchase available; localize copy and currency using the selected region.

Hidden or collapsed sections remain structurally representable in the candidate AST, but only visible content is rendered. A collapsed section renders a compact summary with its heading and any applicable CTA.

### CTA rules

The page must include exactly one `primaryCtaId` reference that resolves to a CTA attached to a visible `primary-cta` or `ticket-inventory` section. Its label key must exist in `localization.strings`, and its target must be a safe same-origin path beginning with `/`. Event rules may change its localized label and position but may not remove it.

### Localization, currency, and units

- `locale`, `currency`, `temperatureUnit`, and `timeZone` come from the selected `RegionPreset`.
- Ticket prices are formatted with the region’s currency and locale. Currency conversion is outside this stage’s compiler contract; source prices must not be relabeled as converted prices.
- Temperature display converts canonical Celsius weather values to Fahrenheit only when the preset selects Fahrenheit.
- All displayed local times use the region’s IANA timezone.
- The holiday label, event status, CTA labels, and weather copy resolve through localization keys. Missing keys are an AST validity failure.

### Lighting, weather, and motion

- Local time from `RegionalSignal.localTime` selects the baseline palette: day uses light tokens; night uses dark tokens.
- Severe weather overrides the baseline with alert colors and reduced motion. Severe weather is selected by the explicit event signal; raw weather codes may tailor advisory text but do not silently change the active event type.
- Traffic Surge overrides density to compact and motion to reduced.
- Flash Drop may use full motion only when the event is not also subject to a severe-weather or traffic-surge override. Because there is one active event, the selected event type determines the applicable override.
- All generated token colors must pass contrast checks. The compiler must not skip verification based on event type.

### Fault injection

A `FaultInjection` is applied to the candidate after normal compilation and before verification. It modifies only the specified candidate property: remove the primary CTA, set an insufficient-contrast color pair, invalidate an AST invariant, or raise complexity beyond the active budget. The fault must be visible in the rejection reason and must never mutate the healthy snapshot.

## 6. Verification Gate & Guardrail Math

Every candidate must pass all checks before it can be promoted. Verification runs in this order and returns the first failure with a stable `RejectionCode` and human-readable reason:

1. **AST validity:** Check supported schema version, required fields, unique non-empty section and CTA IDs, finite priorities, non-negative integer weights, valid enum values, valid localization entries, safe CTA paths, and internally consistent design tokens.
2. **Required primary CTA:** Confirm `primaryCtaId` resolves to a CTA attached to a visible `primary-cta` or `ticket-inventory` section and that its label key resolves.
3. **WCAG contrast:** Check every foreground/background pair used for normal text and large text, including primary action and alert text.
4. **Complexity budget:** Under Traffic Surge, enforce the surge limit on rendered sections.

### WCAG 2.1 contrast

For each sRGB channel value \(c_s\), normalized to \([0,1]\), compute the linear channel \(c\):

\[
c =
\begin{cases}
\frac{c_s}{12.92}, & c_s \le 0.04045 \\
\left(\frac{c_s + 0.055}{1.055}\right)^{2.4}, & c_s > 0.04045
\end{cases}
\]

For relative luminance \(L\), use linearized red, green, and blue channel values \(R\), \(G\), and \(B\):

\[
L = 0.2126R + 0.7152G + 0.0722B
\]

For two luminances \(L_1\) and \(L_2\), where \(L_1 \ge L_2\), calculate:

\[
\text{contrast ratio} = \frac{L_1 + 0.05}{L_2 + 0.05}
\]

Normal text requires a ratio of at least **4.5:1**. Large text requires at least **3:1**; large means at least 18pt regular or 14pt bold. The gate rejects invalid color syntax and any applicable text pair below its threshold. Threshold comparisons must use unrounded values.

### Surge complexity budget

Each section declares an integer `complexityWeight`. The candidate’s rendered complexity is the sum of weights for sections whose visibility is `visible`; collapsed and hidden sections are excluded because they do not render the full section experience.

- Normal budget: **24 points**.
- Traffic Surge budget: **12 points**.

The active budget is 12 during Traffic Surge and 24 otherwise. A candidate exceeding the active budget is rejected with `complexity-budget-exceeded`.

### Rejection and rollback

On success, the engine promotes the candidate as the current healthy snapshot and appends a `promoted` audit entry.

On failure, the engine must not promote or render the candidate. It appends a `rejected` audit entry containing the candidate build ID, stable failure code, reason, signal summary, and diff summary. It then restores the most recent healthy snapshot. When a healthy snapshot exists, record the recovery as `rolled-back` with its build ID; the failed candidate must never overwrite or mutate that snapshot. If no healthy snapshot exists yet, keep the host page unpromoted and show the rejection state in the inspector.

## 7. Verification & Test Plan (Stage 4)

Stage 4 must add automated unit and integration tests under `tests/` using Vitest. Tests must use fixed clocks, controlled weather responses, and deterministic drift seeds; they must not depend on live network access or wall-clock timing.

### Engine unit tests

- Compile identical base AST and signals twice and assert identical structural output for fixed build metadata.
- Assert region presets map to the specified locale, timezone, currency, and temperature unit.
- Assert each event type produces its documented section order, visibility, density, token, motion, and CTA behavior.
- Assert slot, priority, and ID tie-breaking produces stable section ordering.
- Assert collapsed and hidden sections do not count toward rendered complexity; visible sections do.
- Assert the 24-point normal and 12-point surge budgets accept boundary values and reject values above the limit.
- Test WCAG channel linearization at and around `0.04045`, black/white contrast, equal-color contrast, and thresholds immediately below, at, and above 4.5:1 and 3:1.
- Assert invalid hex colors, malformed ASTs, duplicate IDs, missing localization keys, unsafe CTA paths, and missing or hidden primary CTAs fail with the expected rejection code.
- Assert diff generation reports added, removed, changed, and reordered section IDs accurately.

### Snapshot and rollback integration tests

- Promote a valid initial candidate and verify it becomes the current healthy snapshot.
- Inject each fault type and verify rejection, stable reason code, audit entry, and preservation/restoration of the previous healthy snapshot.
- Reject a candidate before any healthy snapshot exists and verify that no invalid page is promoted.
- Promote after a rejection and verify the new valid build becomes healthy and build numbers continue monotonically.
- Verify audit outcomes and candidate IDs distinguish rejection from rollback.

### Adapter tests

- Verify Open‑Meteo requests use the selected preset’s coordinates and request the required current weather fields and timezone.
- Parse a valid response and verify units, timestamps, weather values, and `source: "live"`.
- Simulate network failure, timeout, malformed JSON, missing fields, and non-success responses; verify deterministic per-region fallback and `source: "offline-fallback"`.
- Assert repeated fallback requests for the same region and fixed clock produce equal weather data.

### Drift and UI integration tests

- With fake timers, enable drift and assert each tick advances the index and deterministically changes signals and build number.
- Stop drift or unmount its controller and assert no further ticks or stale rebuilds occur.
- Simulate region and event changes through the Signal Simulator and verify the host renders only the promoted AST while the inspector shows signal state, build result, diff, and audit history.
- Trigger each bad mutation through the UI and verify the page remains on the last healthy build while the inspector shows rejection and rollback.
- Verify prices and weather units are formatted according to the active region and local time display uses its timezone.
- Verify the app remains usable with the offline fallback and does not require live network access for core demo flows.