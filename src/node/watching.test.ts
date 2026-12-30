// Real files, and who hears of what.
import { mkdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, type TestContext, vi } from "vitest";
import { App } from "#node/fixture";
import { Watching } from "#node/watching";

vi.setConfig({ testTimeout: 30_000 });
/** Nobody waits that long for what does come. */
const PATIENCE = { timeout: 10_000, interval: 20 };

function newApp({ onTestFinished }: TestContext) {
  const app = new App({
    ...{ "src/app.ts": "1", "src/pages/dish.ts": "1", "public/robots.txt": "1" },
    ...{ "src/node_modules/a/a.js": "1", "dist/index.html": "1" },
  });
  const heard: string[] = [];
  const watching = new Watching(app.folder, (file) => heard.push(file));
  onTestFinished(() => {
    watching.close();
    app.end();
  });
  watching.look();
  /** Until somebody has heard of this one, and then nobody has heard of anything yet. */
  const hears = async (file: string): Promise<readonly string[]> => {
    await vi.waitFor(() => expect(heard).toContain(file), PATIENCE);
    return heard.splice(0);
  };
  return { app, watching, heard, hears, at: (file: string) => join(app.folder, file) };
}

it.concurrent("one hears of each file that somebody saves, however their editor does that", async (test) => {
  const { app, hears, at } = newApp(test);
  app.write("src/app.ts", "2");
  await hears("src/app.ts");
  // It empties the file, and writes it a bit later.
  writeFileSync(at("src/pages/dish.ts"), "");
  await hears("src/pages/dish.ts");
  app.write("src/pages/dish.ts", "2");
  await hears("src/pages/dish.ts");
  // It writes a new one, and puts that into the place of the old one.
  for (const text of ["3", "4"]) {
    writeFileSync(at("src/app.ts~"), text);
    renameSync(at("src/app.ts~"), at("src/app.ts"));
    await hears("src/app.ts");
  }
  app.write("index.html", "1");
  await hears("index.html");
  app.write("public/about.html", "1");
  await hears("public/about.html");
  app.remove("src/app.ts");
  await hears("src/app.ts");
});
it.concurrent("nobody hears of what is installed or made", async (test) => {
  const { app, watching, heard, hears } = newApp(test);
  watching.look(["node_modules/b/b.js", "src/app.ts"]);
  app.write("src/node_modules/a/a.js", "2");
  app.write("dist/index.html", "2");
  app.write("src/app.ts", "2");
  expect(new Set(await hears("src/app.ts"))).toEqual(new Set(["src/app.ts"]));
  expect(heard).toEqual([]);
});
// Not beside the others: they would take the number that has just become free.
it("a folder that is gone and comes back is watched again", async (test) => {
  const { app, heard, hears, at } = newApp(test);
  /** Until one hears of the file itself, and not only that its folder is there. The first time can be the last word of the old one. */
  const isWatched = async (): Promise<void> => {
    for (const time of [1, 2, 3]) {
      heard.length = 0;
      await vi.waitFor(() => {
        app.write("src/pages/dish.ts", `${time} ${Math.random()}`);
        expect(heard, `the ${time}. time`).toContain("src/pages/dish.ts");
      }, PATIENCE);
    }
    heard.length = 0;
  };
  // As when somebody goes to another branch, and back a while later.
  app.remove("src/pages");
  await hears("src/pages");
  app.write("src/pages/dish.ts", "2");
  await hears("src/pages");
  await isWatched();
  // As when a package gets built. Mostly, the disk gives the new folder the number of the old one, so nobody may go by that alone.
  const numberNow = (): number => statSync(at("src/pages")).ino;
  const before = numberNow();
  for (let tries = 20; tries > 0; tries -= 1) {
    app.remove("src/pages");
    app.write("src/pages/dish.ts", "3");
    tries = numberNow() === before ? 0 : tries;
  }
  await isWatched();
});
it.concurrent("a folder that only a build has found counts from the moment in which that has begun", async (test) => {
  const { app, watching, heard, hears } = newApp(test);
  const shared = new App({ "index.ts": "1" });
  test.onTestFinished(() => shared.end());
  const file = join("..", shared.folder.split("/").at(-1) ?? "", "index.ts");
  // Nothing in there is newer than this.
  watching.look([file], Date.now() + 60_000);
  shared.write("index.ts", "2");
  await hears(file);
  // This one is newer, so the build may have read it half.
  const since = Date.now();
  mkdirSync(join(app.folder, "src/more"));
  app.write("src/more/a.ts", "1");
  await hears("src/more");
  heard.length = 0;
  watching.look(["src/more/a.ts"], since);
  expect(heard).toContain("src/more");
  // Nobody hears of it twice.
  watching.look(["src/more/a.ts"], since);
  expect(heard.filter((one) => one === "src/more")).toHaveLength(1);
});
