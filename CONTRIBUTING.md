# Contributing

1. Make a branch from `dev`, one for each change.
2. Run `bun run check` before you push. A git hook runs it on every push, too. For a change to how a page looks, run `bun run test:browser` as well. CI runs both.
3. Open a pull request into `dev`.

`main` gets everything at once, when a release brings `dev` over. Never open a pull request into it for a change of your own.

**Commit messages** are [conventional](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.

**The changelog:** when your change makes a difference to an app that uses the package, write that into a file of its own, `changes/<short-name>.md`, as one line or a few: `- **What it is.** What changes for an app.` So two pull requests never conflict there. Whoever cuts a release runs `bun run changes` on its branch, and that puts all of them into [CHANGELOG.md](CHANGELOG.md).

**Sizes:** each part has a budget in `size-limits.json`, with room. Touch it only when it's used up, and say why in the pull request. The summary of the `check` job says how much larger or smaller each part got.

**Nobody publishes.** The package isn't on npm yet, and `"private": true` in `package.json` makes sure of it.

[CLAUDE.md](CLAUDE.md) has the commands and the rules of the code, for people as much as for agents.
