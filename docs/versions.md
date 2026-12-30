# What you can rely on

From 0.3.0 on, these things hold from one version to the next. That's the number of the release 2026.12.3, and no release before it has one.

1. **Later versions read what 0.3 or a later one has written:** a board as `room.start()` says it, and each drawing as [short text](short-text.md). Real versions have written some boards for that, and a test opens them with every change to this package. Those of 2026.12.1 and 2026.12.2 are among them.
2. **An older version never writes over what it can't read.** A stored board says which words it can have in it. With more than it knows, a `Room` doesn't begin, and nothing gets stored: [Two versions at once](server.md#two-versions-at-once).
3. **The server goes first, then its pages.** A new server understands older pages. An older server refuses what only a new page can say.
4. **0.3.1 asks nothing of your app, and 0.4.0 may.** The [changelog](https://github.com/fitzzero/quickdraw-ui/blob/main/CHANGELOG.md) says what to change then. `^0.3.0` takes the first one, and never the second.
5. **`Wire` and `Talk`, which an app writes itself, only get members that you can leave out.** So yours still compiles, and does what it did.
6. **[The program](develop.md) finds an app where it finds it now:** `src/app.ts`, `src/main.ts`, `index.html`, `public` and `.env`, with all that stands beside them on that page. Its words stay as well, and so do `PUBLIC_` and `NEXT_PUBLIC_` as the only names that get into a page.
7. **[Which file of a finished app belongs to which address](hosts.md#what-is-in-the-folder) stays,** and so does what `serve` from `/node` and `quickdraw-ui start` say about each. So your host needs no other rules after an update. Lines of your own in `public/_headers` and `public/_redirects` still come before ours.

And these can be different in any version:

- **What comes from `/unstable`.** Whoever builds on that pins the version.
- **How messages are worded,** also those in an answer to a stroke. They are for people and agents. Code reads fields such as `isTaken` and `isGone`.
- **What stands in `dist/assets`,** and the names of these files. Whatever `quickdraw-ui dev` answers at `/assets`, too.
- **What we say ourselves in `_headers`, and the policy in each HTML.** Both can get stricter.
- **The HTML and the style sheets of a page.** Only the classes `qd` and `v` stay, and `data-scrolled`: [what they are for](code.md#a-page-that-is-there-before-its-script). A test finds the rest [as a screen reader does](code.md#tests).

## From 2026.12.2 to 0.3.0

A server with 2026.12.2 or older doesn't look whether a board is newer than itself. When it opens one that 0.3.0 has stored, it takes out every box that has an arrow or curly quotes in its name, with all that is in it. [A walk](board.md#steps-to-walk-through) loses its steps, and a box loses the word [`placed`](drawing.md#where-it-stands). And the next time it stores that board, all of this is gone for good. So:

1. **Stop every server with 2026.12.2 or older** before the first one with 0.3.0 starts.
2. **Keep a copy of your boards** from before that.
3. **Don't go back** to one of these with a board that 0.3.0 has stored.
