---
paths:
  - "src/node/**"
  - "src/web/pages/**"
  - "src/web/develop/**"
  - "src/web/again.ts"
  - "src/web/early.ts"
  - "src/web/first.ts"
  - "bin/**"
  - "demo/parts/**"
  - "scripts/package/program.ts"
  - "browser/develop*"
  - "browser/finished*"
  - "browser/first*"
  - "browser/going*"
  - "browser/ready*"
---

# Apps: several pages, and the program

The program's words and answers stand in [docs/develop.md](../../docs/develop.md), and what a host has to do in [docs/hosts.md](../../docs/hosts.md). Apps count on each of them.

## Several pages

- **Nothing in `src/web/pages` asks a browser before `play`.** So a build can ask an app which pages it has, and what each of them shows at first. `src/web/pages/pages.test.ts` runs in Node.
- **What a device keeps of what all pages share, only `src/web/pages/device.ts` and `src/web/first.ts` read,** under `quickdraw-ui:<scope>:<name>`. Choosing what `start` gives anyway removes the entry, and `localStorage` is always behind `typeof document !== "undefined"` and `try` for Node 22 and strict browsers. What a build explores of `keeps` and `here.isDark` stands in `src/web/pages/choices.ts`, which only `src/web/pages/ahead.ts` imports so no browser downloads it.
- **What the browser keeps of the way through an app, only `src/web/pages/kept.ts` writes,** and for a board that fills the window, `src/web/board/back.ts`. Both leave alone what others have put into `history.state`, because one can lie above the other. Only another page takes nothing of that along, or a board would think that it still lies over all of it. And a tab outlives an update of the app, so another version may have written what stands there: `keptNow` only takes what is sound.
- **An address only follows what somebody does once they rest,** because a browser takes only so many: Safari throws then, and Chrome says nothing. And while a page goes, only the place is written, at `beforeunload` as well, and never another address. With one, Chrome and Safari forget the whole entry on a reload.
- **Whoever adds a way to get to a page, or away from it, adds it to `browser/going-walk.ts`,** which goes through an app at random. `browser/going.spec.ts` and the six beside it hold all of this.
- **No part in `demo/parts` has a line for a key, a role or the focus.** When one needs that, the engine is what has to change.

## While somebody develops

- **`src/web/pages/develops.ts` stands in the place of `src/web/pages/code-of.ts` then** (`#code-of` in `package.json`), and a finished app has nothing of it. A page stays the same one while its code changes, and a lazy look loader (`lookCodeOf`) is re-imported inside `renew` so `src/web/develop/changes.ts` sees it in `used` and sweeps the new look across the open page instead of reloading. So whoever gives a page one more word (`Page` in `src/web/pages/page.ts`) says in `src/web/pages/develops.ts` what new code does with it.
- **`src/web/develop/changes.ts` knows no page,** and imports nothing but types and `src/web/develop/made.ts`. It also has to work when the app's own code doesn't run.
- **Each file of an app keeps its name until something in it is another one** (`src/node/bundles.ts`). A page only takes in what has a new name. So nothing that changes by itself, such as a time or a number that counts, gets into one of them.
- **What a finished page can't do, one can't do with `dev` either:** the policy is the same, and a contract has no schemas (`src/node/core.ts`). Otherwise somebody only hears of that after a release.

## The program, and a finished app

- **esbuild is the app's own.** So the program is handed one (`src/node/esbuild.ts`), and only takes its types. `serve` and `quickdraw-ui start` need nothing but Node, because an image with a finished app has no esbuild. `scripts/package/program.ts` starts both without one.
- **From GitHub, the program is bundled in memory each time** (`bin/quickdraw-ui.js`). So none of its files can lie elsewhere.
- **What a host does with an address, only two lists say** (`src/node/lists.ts`), in the words that Cloudflare reads, and `src/node/answers.ts` reads them for our own server. So whoever changes a line there asks Cloudflare's own code first, the part of miniflare that sends files: `src/node/answers.test.ts` has its answer beside each of ours. An app's lines go into ours and never behind them, because Cloudflare joins two lists for one address, and then both would count.
- **A browser keeps what is in `assets` for a year, and nothing else.** So nothing stands there that could be another one under the same name, and nobody may keep that something isn't there. Cloudflare lets a browser keep even that, so whatever asks for a missing file again asks past the browser's cache (`src/web/again.ts`, and `load` in `src/web/pages/code.ts`).
- **Whoever loads a page again asks `isLeaving` first** (`src/web/pages/leaves.ts`). As soon as somebody goes elsewhere, Firefox stops whatever this page still loads, and says of each file that it isn't there. Loading the page again would then keep them from going.
- **Nobody touches the HTML of a page behind `guarded`** (`src/node/html.ts`): its policy has the hash of each script in it, and that counts every space. The lines of `src/web/again.ts` and `src/web/first.ts` stand in each HTML themselves. So they stay few, and are the same on all pages. What differs stands beside them as data (`saidOf` in `src/node/picture.ts`).
- **A page stands in its HTML, and begins with just that in the browser** (`fromHtml` in `src/web/pages/stage.ts`): the words of its address are only names then, `"[id]"`. By that, each row finds its element, and whatever somebody has done there belongs to the right one. Only then does the page say what is true. So whatever a page is told at first, `nowAhead` says for both (`src/web/pages/address.ts`), and nothing in a browser knows better before that. `browser/first-picture.spec.ts` and `browser/first-hands.spec.ts` hold all of this.
- **A build only empties a folder that is from here** (`placeFor` in `src/node/folder.ts`), and only once everything is made.
