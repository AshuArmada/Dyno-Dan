# v2 Stage 17 Review Report

**Command:** `codex exec review --uncommitted -m gpt-6-luna -c model_reasoning_effort=high`  
**Codex Thread ID:** `01a243cf-f5fb-7540-9efe-5ab275a733ce`

## Findings

- **[P2] `src/ui/IntelligenceInspector.tsx:12` — Provider API key retention:** Switching provider presets retained the previously entered `apiKey`, which could disclose an entered credential to a different provider or local Ollama endpoint; clearing `apiKey` on provider change avoids unintended secret disclosure.
