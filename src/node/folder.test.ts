// Which folder a build may empty. That it does so only once everything is made, build.test.ts says.
import { existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { App } from "#node/fixture";
import { MARK, placeFor, put } from "#node/folder";
import { HEADERS, REDIRECTS } from "#node/lists";

let app: App;
beforeEach(() => {
  app = new App({ "index.html": "source", "src/app.ts": "", "public/404.html": "source" });
});
afterEach(() => app.end());
const place = (to: string): string => placeFor(app.folder, to);

it("fills one that isn't there yet, is empty, or is from here", () => {
  expect(["dist", "www", "out/pages", "../elsewhere", "..www"].map(place)).toEqual(
    ["dist", "www", "out/pages", "../elsewhere", "..www"].map((to) => join(app.folder, to)),
  );
  // An older version has made no lists.
  app.write("dist/index.html", "old");
  expect(place("./dist/")).toBe(join(app.folder, "dist"));
  app.write("www/_headers", `${MARK}\n/*\n`);
  expect(place("www")).toBe(join(app.folder, "www"));
  symlinkSync(join(app.folder, "www"), join(app.folder, "pages"));
  expect(place("pages")).toBe(join(app.folder, "www"));
});
it("never empties one with anything else in it", () => {
  const why =
    "has something in it that isn't from here, so it stays. Take it away first, or name another folder: --to www";
  app.write("dist/server.js", "compiled");
  expect(() => place("dist")).toThrow(`dist ${why}`);
  expect(() => place("src")).toThrow(`src ${why}`);
  // Somebody has written this one, or another program has made it.
  app.write("pages/index.html", "by hand");
  expect(() => place("pages")).toThrow(`pages ${why}`);
  // Hosts read this list from anybody, so it alone says nothing about who has written it.
  app.write("www/_headers", "/*\n  X-Frame-Options: DENY\n");
  expect(() => place("www")).toThrow(`www ${why}`);
  app.write("www/_headers", `/*\n  X-Frame-Options: DENY\n${MARK}\n`);
  expect(() => place("www")).toThrow(`www ${why}`);
});
it("never empties what the app is made of, whatever lies in there", () => {
  // Some hosts read this file, and then it stands beside a page that somebody has written.
  app.write("_headers", "");
  app.write("public/_headers", "");
  symlinkSync(app.folder, join(app.folder, "src/itself"));
  const all = [".", "", "..", "/", "src/..", app.folder, "public", "public/out", "src/itself"];
  for (const to of all) {
    expect(() => place(to), to).toThrow(
      `The app itself lies in "${to}", and finished files need a folder for them alone: --to www`,
    );
  }
});
it("whoever is stopped in the middle can just begin again", () => {
  const lists = [HEADERS, REDIRECTS];
  const files = new Map([
    [HEADERS, `${MARK}\n`],
    ["index.html", "new"],
    ["assets", "a file in the place of a folder"],
    ["assets/main.js", "so this one fails"],
  ]);
  expect(() => put(place("www"), files, app.folder, lists)).toThrow();
  expect(existsSync(join(place("www"), "index.html"))).toBe(true);
  files.delete("assets");
  put(place("www"), files, app.folder, lists);
  expect(app.read("www/assets/main.js")).toBe("so this one fails");
  // At first, everything goes that is no page. What says that the folder is from here stays until there's a new one.
  const stopped = new Map(files);
  stopped[Symbol.iterator] = () => {
    throw new Error("stopped");
  };
  expect(() => put(place("www"), stopped, app.folder, lists)).toThrow("stopped");
  expect(existsSync(join(app.folder, "www/assets"))).toBe(false);
  expect(place("www")).toBe(join(app.folder, "www"));
  expect([app.read("www/_headers"), app.read("www/index.html")]).toEqual([`${MARK}\n`, "new"]);
});
