# Contributing

1. Make a branch from `dev`, one for each change.
2. Run `bun run check` before you push. A git hook runs it on every push, too. For a change to how a page looks, run `bun run test:browser` as well. CI runs both.
3. Open a pull request into `dev`.

`main` gets everything at once, when a release brings `dev` over. Never open a pull request into it for a change of your own.

**Commit messages** are [conventional](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.

**The changelog:** when your change makes a difference to an app that uses the package, add a line to [CHANGELOG.md](CHANGELOG.md) under `## [Unreleased]`.

**Nobody publishes.** The package isn't on npm yet, and `"private": true` in `package.json` makes sure of it.

[CLAUDE.md](CLAUDE.md) has the commands and the rules of the code, for people as much as for agents.
