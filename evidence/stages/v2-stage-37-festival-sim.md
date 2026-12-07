# v2 Stage 37 — Festival Presets, URL Simulation & Hosting Config

**Stage:** `v2-37`  
**Commit:** `03503b1`

## Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `workspace-write`
- **Codex Thread IDs:** `01a24f5c-df6f-7cb0-b4e6-f33999d0e60b` / `01a24f63-fd25-7792-a797-7a3a558cf56c`

## Scope

- Added major festival `FestivalMotif` support and 60 regional presets across IN, JP, US, DE, and RU, with WCAG contrast thresholds of `>= 4.5` for text and `>= 3.0` for accents.
- Added a reversible geometric SVG festival card in `src/sdk/domMutator.ts`, mounted through `[data-dyno-festival-slot]`.
- Added the `simulatedNow` clock to `VerificationEnvironment` and simulation helpers in `src/sdk/simulation.ts`.
- Added `parseSimulationOverrides` and `bootDynoFromScript` URL overrides for `dyno_region`, `dyno_date`, `dyno_time`, `dyno_device`, `dyno_network`, and `dyno_motion`.
- Added Vercel and GitHub Pages deployment configurations in `vercel.json` and `.github/workflows/deploy-pages.yml`.
