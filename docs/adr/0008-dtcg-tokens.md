# 0008 — DTCG tokens with generated platform outputs

**Status:** accepted

**Context:** three UI platforms must look identical, and hand-maintained color constants drift
within days.

**Decision:** `packages/design-tokens/tokens/*.json` uses the DTCG format. A build script resolves
references, converts OKLCH to sRGB for Swift and Kotlin, and writes CSS custom properties, a TS
module, a Swift enum and a Kotlin object. `tokens:check` fails CI when outputs are stale.

**Consequences:** one edit updates all platforms; the build must stay deterministic. App code may
alias semantic tokens but may never introduce raw values.
