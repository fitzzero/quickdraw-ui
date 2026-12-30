import { afterEach, expect, it } from "vitest";
import { App, SEVERAL } from "#node/fixture";
import { environmentIn, findIn, valuesOf } from "#node/found";

let app: App | undefined;
afterEach(() => app?.end());
const appWith = (files: Readonly<Record<string, string>>): App => (app = new App(files));

it("finds the app where one looks first, and needs nothing else", () => {
  const { folder } = appWith({ "src/app.ts": "" });
  const nothing = { html: undefined, main: undefined, documents: [] };
  expect(findIn(folder)).toEqual({ folder, app: "src/app.ts", ...nothing });
  app?.remove("src");
  app?.write("app.ts", "");
  expect(findIn(folder).app).toBe("app.ts");
});
it("finds what an app says itself: its HTML, what runs first, and documents of its own", () => {
  const { folder } = appWith({
    ...SEVERAL,
    ...{ "src/main.ts": "", "index.html": "" },
    ...{ "public/robots.txt": "", "public/lab.html": "", "public/board/index.html": "" },
    ...{ "public/board/[id].html": "", "public/board/new.html": "" },
  });
  const { main, html, documents } = findIn(folder);
  expect([main, html]).toEqual(["src/main.ts", "index.html"]);
  // Where two fit an address, the one that says more comes first.
  expect(documents.map(({ path, entry }) => [path, entry])).toEqual([
    ["/board", "public/board/index.html"],
    ["/board/new", "public/board/new.html"],
    ["/board/[id]", "public/board/[id].html"],
    ["/lab", "public/lab.html"],
  ]);
});
it("says what is missing in a folder without an app", () => {
  const { folder } = appWith({ "src/main.ts": "" });
  expect(() => findIn(folder)).toThrow(`There is no app in ${folder}. It needs a src/app.ts`);
});
it("nobody's own files stand where a browser keeps everything for good", () => {
  const { folder } = appWith({ ...SEVERAL, "public/assets/logo.png": "" });
  expect(() => findIn(folder)).toThrow("public/assets needs another name");
});
it("a value from outside counts more than one that somebody has written down", () => {
  const { folder } = appWith({ ".env": "PUBLIC_API=http://here\nPUBLIC_NAME='Two words' # why\n" });
  expect(environmentIn(folder, { PUBLIC_API: "http://there" })).toEqual({
    PUBLIC_API: "http://there",
    PUBLIC_NAME: "Two words",
  });
  app?.remove(".env");
  expect(environmentIn(folder, {})).toEqual({});
});
it("only names that say so get into a page", () => {
  const all = {
    ...{ PUBLIC_API: 'a "b"', NEXT_PUBLIC_API: "c", SECRET: "d", MY_PUBLIC_API: "e" },
    ...{ PUBLIC: "f", "PUBLIC_(X86)": "g", NODE_ENV: "test" },
  };
  expect(valuesOf(all, "production")).toEqual({
    "process.env": "{}",
    "process.env.NODE_ENV": '"production"',
    "process.env.PUBLIC_API": '"a \\"b\\""',
    "process.env.NEXT_PUBLIC_API": '"c"',
  });
});
