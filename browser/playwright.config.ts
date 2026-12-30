import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "playwright/test";

const isCi = process.env["CI"] !== undefined;
const pathOf = (from: string): string =>
  realpathSync(fileURLToPath(new URL(from, import.meta.url)));
const checkout = pathOf("..");
/**
 * Each checkout has a port of its own, out of its path. So two of them can run their tests at the same time, and each one tests
 * itself. `bun run dev` has another one, because nobody can ask it whose pages it has.
 */
const port = 20_000 + (createHash("sha256").update(checkout).digest().readUInt32BE() % 10_000);
const server = `http://127.0.0.1:${port}`;
const BROWSERS = ["chromium", "firefox", "webkit"] as const;
/** So many are for this process. In a container that can be far less than the machine has, and Playwright itself counts those. */
const CORES = availableParallelism();
/** Pixels of the screen for each one of the page. */
const DENSITIES = [1, 2, 3];
const chromium = (density: number): string[] => [
  // CI has no graphics card. Chrome's own painter in software draws the same.
  ...["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  // Without this, Chrome lays a page out for one pixel each and makes the picture bigger. No real
  // screen does that.
  `--force-device-scale-factor=${density}`,
  // On a finer screen, Chrome never rounds how wide a letter is. The bare one for tests does, for each font that it has fallen
  // back to because the first one lacks a letter: on a page after making it larger, and in a canvas before that. With this, it
  // draws as the Chrome does that people have.
  ...(density > 1 ? ["--font-render-hinting=none"] : []),
];

/**
 * Before its first picture, Firefox asks a small program of its own what the screen can do. On a cold machine that answers
 * late, and after about four seconds Firefox goes without WebGL for good. With this it has WebGL whatever comes back.
 */
const FIREFOX = {
  "webgl.force-enabled": true,
  // It lets no page read a file, except for the fonts in a few folders. Without this, it goes without ours and says nothing.
  "security.sandbox.content.read_path_whitelist": `${pathOf("../node_modules/dejavu-fonts-ttf/ttf")}/`,
};

/**
 * On Linux, all three take the font that comes with the tests. With another one, a letter can stand right between two places, and
 * then the page and a canvas round it to different ones. On a Mac and on Windows, no browser reads this file.
 */
const env = { ...process.env, FONTCONFIG_FILE: pathOf("fonts.conf") };

/**
 * `bun run test:browser` tries the demo pages in all three kinds of browsers. For one of them, or one
 * test: `bun run test:browser -- --project "firefox*" -g "nothing moves"`.
 */
export default defineConfig({
  testDir: ".",
  outputDir: "../test-results",
  // What a test writes down stands beside it, so somebody can read it.
  snapshotPathTemplate: "{testDir}/{arg}{ext}",
  fullyParallel: true,
  // On CI nobody else needs the machine. One for each core is a little quicker there than one less, and more of them aren't.
  workers: isCi ? CORES : Math.ceil(CORES / 2),
  forbidOnly: isCi,
  // When a test gives up on what doesn't come. That's no guess of how long something takes: only what is broken takes that long,
  // and a busy machine may take its time. The first picture in Firefox alone can be several seconds: see `FIREFOX`.
  timeout: 180_000,
  expect: { timeout: isCi ? 30_000 : 5_000 },
  // After ten, everybody knows that something is broken. The others would only take longer to say it.
  maxFailures: isCi ? 10 : 0,
  reporter: isCi ? [["list"], ["github"]] : [["list"]],
  use: {
    // A photo is one step as well. At 3x and without a graphics card, a single one can take more than 30 seconds.
    ...{ baseURL: server, locale: "en-US", actionTimeout: isCi ? 120_000 : 10_000 },
    // Without a film: to take one of every page costs a browser without a graphics card as much as the test itself. Whoever
    // wants to see it asks for it: `-- --trace on -g "nothing moves"`.
    trace: { mode: "retain-on-failure", screenshots: false },
    screenshot: "only-on-failure",
  },
  // With `exec`, there is no shell in between, so the server knows when the tests are gone.
  // Only the server of this checkout says yes to its path. When another one has the port, ours says which one, and nothing runs.
  webServer: {
    command: `exec node server.ts ${port}`,
    url: `${server}/checkout?${encodeURIComponent(checkout)}`,
    reuseExistingServer: true,
  },
  projects: BROWSERS.flatMap((browserName) =>
    DENSITIES.map((density) => ({
      name: `${browserName} ${density}x`,
      // Only a picture is another one there.
      testMatch: density === 1 ? /spec/ : /picture\.spec/,
      use: {
        ...{ browserName, deviceScaleFactor: density },
        launchOptions: {
          env,
          ...(browserName === "chromium" && { args: chromium(density) }),
          ...(browserName === "firefox" && { firefoxUserPrefs: FIREFOX }),
        },
        // Firefox needs no window for WebGL, only a screen that it can ask, and on CI that's `xvfb-run`. Windows would lie
        // on top of each other, and it nearly stops the ones that nobody can see.
        headless: true,
      },
    })),
  ),
});
