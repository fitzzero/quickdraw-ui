import { availableParallelism } from "node:os";
import { defineConfig } from "playwright/test";

const isCi = process.env["CI"] !== undefined;
const server = "http://127.0.0.1:3061";
const BROWSERS = ["chromium", "firefox", "webkit"] as const;
/** Pixels of the screen for each one of the page. */
const DENSITIES = [1, 2, 3];
const chromium = (density: number): string[] => [
  // CI has no graphics card. Chrome's own painter in software draws the same.
  ...["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  // Without this, Chrome lays a page out for one pixel each and makes the picture bigger. No real
  // screen does that.
  `--force-device-scale-factor=${density}`,
];

/**
 * Before its first picture, Firefox asks a small program of its own what the screen can do. On a cold machine that answers
 * late, and after about four seconds Firefox goes without WebGL for good. With this it has WebGL whatever comes back.
 */
const FIREFOX = { "webgl.force-enabled": true };

/**
 * `bun run test:browser` tries the demo pages in all three kinds of browsers. For one of them, or one
 * test: `bun run test:browser -- --project "firefox*" -g "nothing moves"`.
 */
export default defineConfig({
  testDir: ".",
  outputDir: "../test-results",
  fullyParallel: true,
  ...(isCi && { workers: Math.max(1, availableParallelism() - 1) }),
  forbidOnly: isCi,
  timeout: 60_000,
  // On a cold machine, the first picture in Firefox waits several seconds for an answer about the screen: see `FIREFOX`.
  expect: { timeout: isCi ? 20_000 : 5_000 },
  reporter: isCi ? [["list"], ["github"]] : [["list"]],
  use: { baseURL: server, locale: "en-US", trace: "retain-on-failure", actionTimeout: 10_000 },
  webServer: { command: "bun run dev", url: server, reuseExistingServer: true },
  projects: BROWSERS.flatMap((browserName) =>
    DENSITIES.map((density) => ({
      name: `${browserName} ${density}x`,
      // Only a picture is another one there.
      testMatch: density === 1 ? /spec/ : /picture\.spec/,
      use: {
        ...{ browserName, deviceScaleFactor: density },
        ...(browserName === "chromium" && { launchOptions: { args: chromium(density) } }),
        ...(browserName === "firefox" && { launchOptions: { firefoxUserPrefs: FIREFOX } }),
        // Firefox needs no window for WebGL, only a screen that it can ask, and on CI that's `xvfb-run`. Windows would lie
        // on top of each other, and it nearly stops the ones that nobody can see.
        headless: true,
      },
    })),
  ),
});
