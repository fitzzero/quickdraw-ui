---
paths:
  - "src/node/**"
  - "src/web/pages/**"
  - "src/web/develop/**"
  - "src/web/again.ts"
  - "bin/**"
  - "demo/parts/**"
  - "scripts/package/program.ts"
  - "browser/develop*"
  - "browser/finished*"
  - "browser/going*"
  - "browser/ready*"
---

# Apps

- **What the browser keeps of the way through an app, only `src/web/pages/kept.ts` writes,** and for a board that fills the window, `src/web/board/back.ts`. Both leave alone what others have put into `history.state`, because one can lie above the other. Only another page takes nothing of that along. And a tab outlives an update of the app, so another version may have written what stands there: `keptNow` only takes what is sound. An address only follows what somebody does once they rest, because a browser takes only so many: Safari throws then, and Chrome says nothing. And while a page goes, only the place is written, at `beforeunload` as well, and never another address. With one, Chrome and Safari forget the whole entry on a reload. `browser/going.spec.ts` and the six beside it hold that. One of them goes through an app at random (`browser/going-walk.ts`), so whatever is new on the way belongs into that one, too.
- **Nothing in `src/web/pages` asks a browser before `play`.** So a build can ask an app which pages it has, and what each of them shows at first. `src/web/pages/pages.test.ts` runs in Node.
- **The program is `src/node`, and `bin/quickdraw-ui.js` begins it.** Nothing that runs in a page takes anything from it. esbuild is the app's own, so the program is handed one, and only takes its types. From GitHub it's bundled in memory each time, so none of these files can lie elsewhere. What it finds, its words and its answers stand in [docs/develop.md](../../docs/develop.md), and apps count on each. `browser/develop.spec.ts` starts it as somebody does.
- **One door leads there: `/node`, with `serve` for an app's own server.** That and `quickdraw-ui start` need nothing but Node, because an image with a finished app has no esbuild. `scripts/package/program.ts` starts both without one.
- **What a host does with an address, only two lists say** (`src/node/lists.ts`), in the words that Cloudflare reads, and `src/node/answers.ts` reads them for our own server. `answers.test.ts` has Cloudflare's answer beside each of ours. So whoever changes a line there asks Cloudflare's own code first, the part of `miniflare` that sends files. An app's lines go into ours and never behind them, because Cloudflare joins two lists for one address, and then both would count.
- **A browser keeps what is in `assets` for a year, and nothing else.** So nothing stands there that could be another one under the same name, and nobody may keep that something isn't there. Cloudflare lets a browser keep even that, so whatever asks for a missing file again asks past the browser's cache (`src/web/again.ts`, and `load` in `src/web/pages/code.ts`).
- **Nobody touches the HTML of a page behind `guarded`** (`src/node/html.ts`): its policy has the hash of each script in it, and that counts every space. The lines of `src/web/again.ts` stand in each HTML themselves. So they import nothing, and stay few.
- **What a finished page can't do, one can't do with `dev` either:** the policy is the same, and a contract has no schemas (`src/node/core.ts`). Otherwise somebody only hears of that after a release.
- **A build only empties a folder that is from here** (`placeFor` in `src/node/folder.ts`), and only once everything is made.
- **While somebody develops, `develops.ts` stands in the place of `code-of.ts`** (`#code-of` in `package.json`, by a condition that only the program asks for). So a finished app has nothing of it, nor of what only the program wants to know of an app (`tell`). A page there stays the same one while its code changes. So whoever gives a page one more word (`Page` in `src/web/pages/page.ts`) says in `develops.ts` what new code does with it.
- **Each file of an app keeps its name until something in it is another one** (`src/node/bundles.ts`). A page only takes in what has a new name. So nothing that changes by itself, such as a time or a number that counts, gets into one of them.
- **`src/web/develop/changes.ts` knows no page,** and imports nothing but types and `made.ts`. It also has to work when the app's own code doesn't run.
- **A part to take is a folder in `demo/parts`** with its `drawing.ts` and its `app.ts`, and a line in `parts.ts` and in `drawings.ts` there. `docs/parts.md` has both files to the letter, because whoever builds an app only has that page. `demo/parts/parts.test.ts` holds them together. `browser/ready.spec.ts` uses each part with the mouse and with keys alone, and `browser/ready-looks.spec.ts` looks at it in all looks of that page.
- **No part has a line for a key, a role or the focus.** When one needs that, the engine is what has to change.
