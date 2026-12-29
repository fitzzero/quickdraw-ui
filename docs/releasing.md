# Releasing

For whoever brings `dev` to `main`. An app needs nothing of this, so the package doesn't have this page.

## How a release goes

**A release is a merge into `main`,** and what comes after that goes by itself.

1. **Run `bun run changes 2026.12.4`,** with the name of the new release, on its branch or in a pull request into `dev` right before it. The files of [`changes/`](../changes/README.md) go into [CHANGELOG.md](../CHANGELOG.md), and the release gets its number.
2. **Merge into `main`** when CI is green. It's red as long as `changes/` still has something in it.
3. **[`publish.yml`](../.github/workflows/publish.yml) asks npm for that number.** When npm doesn't have it yet, the workflow makes the package, tries it, sends it out and tags the commit, for example with `v0.3.1`.
4. **Bring `main` back into `dev`.** Then the next release counts on from there.

A merge without a new number sends nothing to npm.

**`bun run package` makes what npm gets,** in `npm/`: JavaScript and types for each file of `src`, with the sources and the pages for apps beside them. Then it packs that as npm does, and takes it into an empty app outside of this repository. There the small app of the README gets built, the compiler reads all types, and plain Node loads every part. From GitHub, an app still gets the sources alone.

## The number

A release has a name, 2026.12.3, and a number, 0.3.0. Both stand above its lines in the changelog, and npm only knows the number.

- **0.3.1 comes after 0.3.0,** and an app with `^0.3.0` takes that without asking.
- **0.4.0 comes after it when a change [asks something of an app](../changes/README.md).** No app gets that by itself.
- **For another number,** such as 1.0.0, change `version` in `package.json` and `VERSION` in `src/twin/made.ts`. The next release takes that one, as long as it's higher.
- **For the same name everywhere,** write a name there, 2026.12.3. From then on, the number of each release is its name. There is no way back, because for npm 2026 is always newer than 0.4.0. And `^2026.12.3` takes everything until the end of the year, also what asks something of an app.

## The first time

This takes ten minutes, and it's for whoever owns `@fitzzero` on npm. It begins once the release 2026.12.3 is in `main`. That's 0.3.0, the first one for npm. Until you have sent it out, "Publish" stays green, and only says that the package isn't on npm yet.

**What you need:** Node 24 or later, [bun](https://bun.sh), [`gh`](https://cli.github.com), logged in as an admin of this repository, and an account on npm with a second factor. npm takes no package by hand from an account without one.

**1. Make the package,** from a `main` in which nothing is changed:

```bash
git switch main && git pull
git status --short   # has to say nothing
bun install
bun run package
```

At the end, it says `npm/ has @fitzzero/quickdraw-ui 0.3.0`, and that an empty app took it.

**2. Send it out.** npm opens the browser for you to log in. The first `publish` only shows what would go out, and the second one asks for your second factor:

```bash
npm login
npm publish ./npm --access public --dry-run
npm publish ./npm --access public
```

It's `./npm`, and never `npm` alone: that is the name of another package. Then tag the commit, with the number that npm has shown:

```bash
git tag v0.3.0 && git push origin v0.3.0
```

**3. Let only `main` publish.** The job that publishes runs in an environment on GitHub, `npm`. These two commands make it, and let no other branch in. So nobody gets to npm from a branch of theirs, whatever they write into the workflow there:

```bash
echo '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' |
  gh api -X PUT repos/fitzzero/quickdraw-ui/environments/npm --input -
gh api -X POST repos/fitzzero/quickdraw-ui/environments/npm/deployment-branch-policies -f name=main -f type=branch
```

It comes before the next step, because nobody can change the form there later. And without it, GitHub makes the environment by itself, open for all branches.

**4. Let the workflow publish from now on.** On npmjs.com, open the package, then "Settings", and under "Trusted Publisher" choose "GitHub Actions":

| Field                | What goes in                                                       |
| -------------------- | ------------------------------------------------------------------ |
| Organization or user | `fitzzero`                                                         |
| Repository           | `quickdraw-ui`                                                     |
| Workflow filename    | `publish.yml`                                                      |
| Environment name     | `npm`                                                              |
| Allowed actions      | Also `npm publish`. By itself, npm only allows `npm stage publish` |

With npm 11.15 or newer, this line does the same: `npm trust github @fitzzero/quickdraw-ui --repo fitzzero/quickdraw-ui --file publish.yml --env npm --allow-publish`.

**5. Release once more within two days.** npm drops the form when the workflow hasn't published anything by then. [What changes on that day](#what-changes-on-that-day) is ready, and is reason enough for a release.

**6. Lock the other door,** once "Publish" has sent that one out. In the same settings, under "Publishing access", choose "Require two-factor authentication and disallow tokens".

## When "Publish" is red

- **npm wants a login (`ENEEDAUTH`), or finds nothing (404):** it doesn't know the workflow. One field of the form is wrong, `npm publish` isn't allowed, or its two days are over. One can't change a form, so delete it and fill in a new one. Then press "Re-run failed jobs".
- **GitHub says that `main` isn't allowed to deploy to `npm`:** the second command of step 3 is missing.
- **npm can't be asked:** press "Re-run all jobs". Nothing goes out twice, because npm takes each number only once.
- **It's green, but says that the package isn't on npm, right after the first time:** npm needs some minutes to show a new package.

## What changes on that day

Once the package is there, the README may say so. git takes these lines right out of this page, and npm's own README has them from the first time on:

```bash
git fetch origin
git switch -c on-npm --no-track origin/dev && git apply docs/releasing.md
```

Then delete this last part of the page, and bring all of it into `dev`. Until that day a test makes sure that it still fits. So whoever changes one of these lines changes it here as well.

````diff
diff --git a/CONTRIBUTING.md b/CONTRIBUTING.md
--- a/CONTRIBUTING.md
+++ b/CONTRIBUTING.md
@@ -20,3 +20,3 @@

-**Nobody publishes.** The package isn't on npm yet, and `"private": true` in `package.json` makes sure of it. [Releasing](docs/releasing.md) has what is ready for that.
+**Nobody publishes by hand.** A release into `main` does that by itself, and `"private": true` in `package.json` makes sure that nobody sends out this repository instead of the package. [Releasing](docs/releasing.md) has all of it.

diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -37,3 +37,3 @@ bun run dev

-**Your app doesn't go into this repository.** It needs nothing of the above, only the package. That one isn't on npm: npm takes it from GitHub, and your lockfile keeps the commit. It's TypeScript as we write it, without a build, and your bundler compiles it like your own files. esbuild and Vite do that without any settings.
+**Your app doesn't go into this repository.** It needs nothing of the above, only the package from npm. That's JavaScript with types, so esbuild, Vite and Next.js take it without any settings, and so does Node.

@@ -118,3 +118,3 @@ Then start it, and open the address that it says:
 ```bash
-npm install --allow-git=root github:fitzzero/quickdraw-ui
+npm install @fitzzero/quickdraw-ui
 npx vite
@@ -126,6 +126,6 @@ npx vite
 - **`bones` is the plain look,** by day and by night. It draws an edge around a box, but not around one that is [called `Row` or `Column`](docs/drawing.md#names-and-addresses). [Looks](docs/looks.md) says how to write one of your own.
-- **npm 12** takes nothing from GitHub without `--allow-git=root`. pnpm and bun take the same address, and need no flag.
 - **With esbuild,** the second line is `npx esbuild main.ts --bundle --outdir=. --servedir=. --watch=forever`.
 - **In a `tsconfig.json`,** TypeScript 6 and 7 need nothing but `"strict": true`. 5.9 also wants `"module": "esnext"`, `"moduleResolution": "bundler"` and `"target": "es2022"`. If you set `lib`, it has to hold `"ES2022"`, `"DOM"` and `"DOM.Iterable"`.
-- **Pin it** with the full commit: `github:fitzzero/quickdraw-ui#<commit>`. [CHANGELOG.md](https://github.com/fitzzero/quickdraw-ui/blob/main/CHANGELOG.md) says what each release changes.
+- **`^0.3.0` takes fixes,** and never a release that asks something of your app. [CHANGELOG.md](https://github.com/fitzzero/quickdraw-ui/blob/main/CHANGELOG.md) says what each one changes.
+- **What isn't released yet** comes from GitHub, with the full commit: `npm install --allow-git=root github:fitzzero/quickdraw-ui#<commit>`. That's TypeScript as we write it, without a build, and your bundler compiles it like your own files. pnpm and bun take the same address without the flag.

diff --git a/VISION.md b/VISION.md
--- a/VISION.md
+++ b/VISION.md
@@ -72,3 +72,3 @@ In the order of the yearly State of CSS, HTML, JS and React surveys. No survey a
 - **[quickdraw-starter](https://github.com/fitzzero/quickdraw-chat) is the first app that uses it.**
-- **npm comes last.** Until then an app pins a commit of this repository.
+- **npm gets JavaScript with types,** at each release. This repository stays TypeScript without a build.

diff --git a/changes/on-npm.md b/changes/on-npm.md
new file mode 100644
--- /dev/null
+++ b/changes/on-npm.md
@@ -0,0 +1 @@
+- **The package is on npm:** `npm install @fitzzero/quickdraw-ui`. It's JavaScript with types there, so Next.js needs no `transpilePackages`, and a server loads `/draw`, `/bones`, `/code` and `/board` without a bundler. From GitHub it's still TypeScript, as before.
diff --git a/docs/releasing.md b/docs/releasing.md
--- a/docs/releasing.md
+++ b/docs/releasing.md
@@ -75,3 +75,3 @@ With npm 11.15 or newer, this line does the same: `npm trust github @fitzzero/qu

-**5. Release once more within two days.** npm drops the form when the workflow hasn't published anything by then. [What changes on that day](#what-changes-on-that-day) is ready, and is reason enough for a release.
+**5. Release once more within two days.** npm drops the form when the workflow hasn't published anything by then. Any release will do.

diff --git a/scripts/docs.test.ts b/scripts/docs.test.ts
--- a/scripts/docs.test.ts
+++ b/scripts/docs.test.ts
@@ -115,6 +115,2 @@ describe("links", () => {

-it("what changes once the package is on npm still fits", () => {
-  execFileSync("git", ["apply", "--check", "docs/releasing.md"]);
-});
-
 describe("the small app", () => {
diff --git a/scripts/package/make.ts b/scripts/package/make.ts
--- a/scripts/package/make.ts
+++ b/scripts/package/make.ts
@@ -70,5 +70,2 @@ export function makePackage(folder: string): Manifest {

-  // README.md says how one gets the package from GitHub, and docs/releasing.md has what it says once it's on npm.
-  const how = [`--directory=${folder}`, `--include=${folder}/README.md`];
-  execFileSync("git", ["apply", ...how, "docs/releasing.md"], { stdio: "inherit" });
   const readme = readFileSync(join(folder, "README.md"), "utf8");
````
