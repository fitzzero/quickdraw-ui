---
paths:
  - "/package.json"
  - "size-limits.json"
  - "src/**/index.ts"
  - "docs/names.md"
  - "docs/releasing.md"
  - "changes/**"
  - "scripts/names*"
  - "scripts/package*"
  - "scripts/size*"
  - ".gitattributes"
---

# The package, and a release

How a version goes out stands in [docs/releasing.md](../../docs/releasing.md), and what one writes for a change in [changes/README.md](../../changes/README.md).

- **Whatever an app can import is a promise.** So a part hands out only what an app needs, and our own code, the demos included, takes everything else from where it stands: `#engine/page`. What only the starter borrows from the inside of a board is in `/unstable`, and nothing else is.
- **Only npm gets JavaScript,** and `bun run package` makes that, with a `package.json` of its own. It takes the parts from `exports`, so a new one comes along by itself, and `exports` here always leads to `src`.
