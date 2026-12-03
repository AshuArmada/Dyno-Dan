# PulseMorph (Dyno-Dan)

PulseMorph is an autonomous, region- and event-driven ticketing portal that rebuilds its page structure and presentation as signals change. Every candidate rebuild is verified before promotion; failed candidates roll back to the last healthy snapshot.

## Features

- Five regions—Tokyo, Mumbai, London, New York, and Berlin—with live Open-Meteo weather and deterministic offline fallbacks.
- Five event modes: normal operations, flash drop, severe weather alert, traffic surge, and regional holiday.
- An autonomous drift loop with deterministic signal changes and reliable timer cleanup.
- A Verification Gate covering AST validity, required primary CTA, WCAG 2.1 contrast, and surge-mode complexity limits.
- Four fault-injection rollback demos: missing CTA, insufficient contrast, invalid AST, and excessive complexity.

## Architecture

- `src/engine/` — framework-agnostic TypeScript for the AST, compiler, rules, guardrails, diffs, and snapshots.
- `src/adapters/` — Open-Meteo integration and deterministic regional fallbacks.
- `src/ui/` — React host page, Signal Simulator, and Rebuild Inspector.

## Local development

```bash
npm install
npm run dev
npm test
npm run build
```

See the [Evidence Pack](EVIDENCE_PACK.md) for stage-by-stage implementation evidence.

## License

Licensed under the [Apache-2.0 License](LICENSE).
