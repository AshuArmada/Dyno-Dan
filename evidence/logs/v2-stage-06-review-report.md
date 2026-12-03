The patch has a millisecond-versus-decay-unit error that prevents the bandit from retaining useful learning, and environment-incompatible arms can reach rendering without passing verification. The SDK also fails to apply ordering on ordinary block-layout hosts, and compiled diffs omit collapsed-section mutations.

Full review comments:

- [P1] Decay posteriors in time units, not milliseconds — C:/Users/Homework/Desktop/dynamic web/src/engine/bandit.ts:55-56
  When rewards arrive at normal wall-clock intervals, `elapsed` is measured in milliseconds but used directly as the exponent for the default `0.995` decay factor. After one second, prior evidence is multiplied by about `0.0067`, so the bandit effectively forgets its learning between visits. Convert elapsed time to the intended decay unit or use an explicit time constant.

- [P1] Verify arms before selecting them for rendering — C:/Users/Homework/Desktop/dynamic web/src/ui/App.tsx:20-20
  The active arm list is passed to the bandit without checking it against the current environment. For example, the built-in full-parallax arm can be selected for a reduced-motion or constrained visitor; `TargetSitePreview` renders its `motionTier` directly, even if the SDK rejects applying it. Filter candidates through the verification gate and render only the verified/effective motion tier, as required by [AGENTS.md:19].

- [P2] Make section ordering work without a flex or grid host — C:/Users/Homework/Desktop/dynamic web/src/sdk/domMutator.ts:26-26
  Setting CSS `order` only changes visual order when the section elements are flex or grid items. On a typical target page with a block-layout container, this SDK call succeeds but leaves sections in their original order, so the portable runtime does not apply the requested variant. Reorder the elements or ensure the host has a compatible layout without overriding its existing layout; the SDK is intended to work on any target site ([AGENTS.md:3,13]).

- [P2] Include collapsed sections in compiled AST diffs — C:/Users/Homework/Desktop/dynamic web/src/engine/mutator.ts:33-36
  `compileMutatedAST` does not use `arm.collapsedIds`, so compiling an arm that collapses a section produces no corresponding AST change and `diffAST` cannot report the collapse (despite `collapsed` being a supported change kind). This makes the inspector’s structural diff omit an applied mutation; represent collapsed state in the compiled AST or include it in the diff input.