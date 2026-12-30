---
paths:
  - "src/lab/**"
  - "src/web/lab/**"
  - "browser/lab*"
---

# The lab

What it shows, and how an app gets one, stands in [docs/lab.md](../../docs/lab.md).

- **The lab is a page like any other** (`src/web/lab/drawing.ts` with a look and a `fill`), and all that somebody chooses there stands in its address. So the same address is always the same picture: nothing in there comes from the clock, from chance or from what was there before.
- **What a part can look like, only `looksOf` says** (`src/lab/looks.ts`), and which boxes are parts, only `appOf` (`src/lab/pieces.ts`). The lab, its addresses, the text for an agent and the board all ask there.
