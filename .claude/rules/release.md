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

- **Only npm gets JavaScript,** and `bun run package` makes that in `npm/`, with a `package.json` of its own. It takes the parts from `exports`, so a new one comes along by itself, and `exports` here always leads to `src`. [docs/releasing.md](../../docs/releasing.md) has the rest.
- **No script called `prepare`, `build` or `install`** in `package.json`. An app can take the package from GitHub, and with one of these npm 10 and pnpm refuse it, and npm 11 loads all of our tools first. bun runs `postprepare` in a checkout, so that's where ours stand.
- **A new part** is a line under `exports` in `package.json`, and a budget in `size-limits.json`. Most have a folder of their own in `src`.
- **Whatever an app can import is a promise.** So a part hands out only what an app needs, and our own code, the demos included, takes everything else from where it stands: `#engine/page`. [docs/names.md](../../docs/names.md) has every name, and a test is red when one comes, goes or gets another part. Whoever means it runs `bun run names`. What only the starter borrows from the inside of a board is in `/unstable`, and nothing else is.
