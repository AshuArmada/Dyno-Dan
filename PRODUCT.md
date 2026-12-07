# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- Primary (intro page): competition judges and first-time viewers who have never heard of Dyno-Dan and need to understand, in under a minute, what it does and see it work.
- Secondary: developers who drop the SDK `<script>` into a site, and site owners who run the policy server and on-site control panel.

## Product Purpose
Dyno-Dan lets any website adapt its layout, colours and motion to each visitor's region, season, device and network, while a math-based safety gate guarantees no adaptation ever breaks accessibility or hides the main button. Success: a newcomer can name the problem, the four-step flow, and see a live target site (Gitify) change for a simulated visitor.

## Positioning
Two-Brain runtime: an async LLM strategist proposes variants, a sub-2 ms contextual Thompson Sampling bandit picks among them live, and a deterministic Verification Gate (WCAG 2.1 contrast, primary CTA presence, safe links, motion budget, locked containers) admits only provably safe variants. Adaptation that cannot break the page.

## Operating Context
- Workbench (React) with three archetype sites plus custom HTML, a persona/cohort simulator, and a bandit/strategist inspector.
- Drop-in SDK `dyno-sdk.global.js`, lazy control panel `dyno-control.global.js` (`?dyno_control=1`), Node policy/reward server with signed session tokens.
- Live demo target: Gitify (separate repo, deployed on Vercel) running the SDK.

## Capabilities and Constraints
- Regional event presets (RU, IN, US, DE, JP) are illustrative and timezone-localized, not cultural claims.
- Never `innerHTML` / `dangerouslySetInnerHTML` / `eval`; stateful containers (`data-dyno-lock`, forms, canvas, video) are never remounted.
- Simulated visitors (URL overrides) send rewards tagged as simulated at 25% weight.

## Brand Commitments
- Name: Dyno-Dan (v2, a.k.a. PulseMorph). Licence Apache-2.0.
- The intro page recolours itself from the live regional palette: the page demonstrates the product on itself.

## Evidence on Hand
- Real: test suite, evidence pack (`EVIDENCE_PACK.md`, `evidence/`), the Gitify integration.
- Absent, do not fabricate: customer logos, testimonials, conversion-lift numbers from production traffic, pricing.

## Product Principles
1. Safety is the product: every adaptation is shown passing the gate.
2. Explain in plain English first, prove with live computation second.
3. Show, don't claim: the demo is a real page changing, not a screenshot.
4. Respect the visitor: reduced motion, slow networks, and accessibility are first-class.

## Accessibility & Inclusion
WCAG 2.1 AA contrast enforced mathematically; `prefers-reduced-motion` honored; keyboard-operable controls.
