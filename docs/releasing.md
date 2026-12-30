# Releasing

For whoever brings `dev` to `main`. An app needs nothing of this, so the package doesn't have this page.

## How a release goes

**A release is a merge into `main`,** and what comes after that goes by itself.

1. **Run `bun run changes 2026.12.8`,** with the name of the new release, on its branch or in a pull request into `dev` right before it. The files of [`changes/`](../changes/README.md) go into [CHANGELOG.md](../CHANGELOG.md), and the release gets its number.
2. **Merge into `main`** when CI is green. It's red as long as `changes/` still has something in it.
3. **[`publish.yml`](../.github/workflows/publish.yml) asks npm for that number.** When npm doesn't have it yet, the workflow makes the package, tries it, sends it out and tags the commit, for example with `v0.3.1`.
4. **Bring `main` back into `dev`.** Then the next release counts on from there.

A merge without a new number sends nothing to npm.

**`bun run package` makes what npm gets,** in `npm/`: JavaScript and types for each file of `src`, with the sources and the pages for apps beside them. Then it packs that as npm does, and takes it into an empty app outside of this repository. There the small app of the README gets built, the compiler reads all types, plain Node loads every part, and the program shows the app of [docs/develop.md](develop.md) and makes finished files of it. From GitHub, an app still gets the sources alone, and the program makes itself out of them each time.

## The number

A release has a name, 2026.12.3, and a number, 0.3.0. Both stand above its lines in the changelog, and npm only knows the number.

- **0.3.1 comes after 0.3.0,** and an app with `^0.3.0` takes that without asking.
- **0.4.0 comes after it when a change [asks something of an app](../changes/README.md).** No app gets that by itself.
- **For another number,** such as 1.0.0, change `version` in `package.json` and `VERSION` in `src/twin/made.ts`. The next release takes that one, as long as it's higher.
- **For the same name everywhere,** write a name there, 2026.12.3. From then on, the number of each release is its name. There is no way back, because for npm 2026 is always newer than 0.4.0. And `^2026.12.3` takes everything until the end of the year, also what asks something of an app.

## The entry that lets the workflow publish

There is no token in this repository. npm has an entry for the package instead, a "Trusted Publisher", and that one names the workflow. It's there, so a release needs nothing of this part. It's for whoever has to make the entry again, for example because `publish.yml` gets another name. They need to be an admin of this repository, with [`gh`](https://cli.github.com), and an owner of the package on npm, with a second factor.

**1. Only `main` may publish.** The job that publishes runs in an environment on GitHub, `npm`, and that one lets no other branch in. So nobody gets to npm from a branch of theirs, whatever they write into the workflow there. When the environment is gone, these two commands make it again:

```bash
echo '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' |
  gh api -X PUT repos/fitzzero/quickdraw-ui/environments/npm --input -
gh api -X POST repos/fitzzero/quickdraw-ui/environments/npm/deployment-branch-policies -f name=main -f type=branch
```

They come before the entry. Without them, GitHub makes the environment by itself, open for all branches.

**2. Make the entry.** On npmjs.com, open the package, then "Settings", and under "Trusted Publisher" choose "GitHub Actions":

| Field                | What goes in                                                       |
| -------------------- | ------------------------------------------------------------------ |
| Organization or user | `fitzzero`                                                         |
| Repository           | `quickdraw-ui`                                                     |
| Workflow filename    | `publish.yml`                                                      |
| Environment name     | `npm`                                                              |
| Allowed actions      | Also `npm publish`. By itself, npm only allows `npm stage publish` |

The environment has to be called exactly as in `publish.yml`. With npm 11.15 or newer, this line does the same: `npm trust github @fitzzero/quickdraw-ui --repo fitzzero/quickdraw-ui --file publish.yml --env npm --allow-publish`.

**It answers "409 Conflict"?** Then the package has an entry already. `npm trust list @fitzzero/quickdraw-ui` shows it, with its id. When something in it is wrong, take it away with `npm trust revoke @fitzzero/quickdraw-ui --id <id>`, and make a new one.

**3. Release within two days.** A new entry is over when the workflow hasn't published anything with it by then. Any release will do.

**4. Lock the other door,** once "Publish" has sent that one out. In the same settings, under "Publishing access", choose "Require two-factor authentication and disallow tokens".

## A package that npm doesn't have yet

As long as npm doesn't know the name in `package.json`, "Publish" stays green and sends nothing. The first version goes out by hand, and [npm's own page](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages) says how. Here, `bun run package` comes first, and then it's `npm publish ./npm --access public`. It's `./npm`, and never `npm` alone: that is the name of another package.

**npm may show `0.0.0-stage` at first.** That's a placeholder of its own, and the real version comes some minutes later. Until then, `npm trust` finds no package.

## When "Publish" is red

- **npm wants a login (`ENEEDAUTH`), or finds nothing (404):** it doesn't know the workflow. One field of [the entry](#the-entry-that-lets-the-workflow-publish) is wrong, `npm publish` isn't allowed, or its two days are over. The entry has an "Edit" on npmjs.com, but [npm says](https://docs.npmjs.com/trusted-publishers/) that the provider and the required fields stay as they are. What always works is to delete the entry and make a new one. Then press "Re-run failed jobs".
- **GitHub says that `main` isn't allowed to deploy to `npm`:** the second command for the environment is missing.
- **npm can't be asked:** press "Re-run all jobs". Nothing goes out twice, because npm takes each number only once.
