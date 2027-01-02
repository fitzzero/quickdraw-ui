// What an app can import is a promise. So whoever changes that hears of it here, and says that they mean it.
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { changesIn, doorsIn, namesNow, namesOn, PAGE, withNames } from "./names/doors";

// The compiler reads all of src.
vi.setConfig({ testTimeout: 60_000 });

const HOW = `Each name in ${PAGE} is a promise to every app: is that what you want? Then run \`bun run names\`. And when a name is gone or has another door, a file in changes/ says what to write instead`;

it("every name of every door stands in docs/names.md", () => {
  expect(changesIn(namesOn(readFileSync(PAGE, "utf8")), namesNow()), HOW).toEqual([]);
});
it("no door hands on values with a star", () => {
  // In an app that loads some of its code later, esbuild can lose one of them, and it's undefined then:
  // https://github.com/evanw/esbuild/issues/4601. Nothing says so, so each door names what it has.
  const withStar = doorsIn("package.json").filter(([, file]) =>
    /^export \* from/m.test(readFileSync(file, "utf8")),
  );
  expect(withStar).toEqual([]);
});
it("tells a new name, one that is gone, and one with another door", () => {
  const known = ["/draw each function", "/draw fill function", "/skin ink function"];
  const now = ["/draw each function", "/draw hint function", "/web ink function"];
  expect(changesIn(known, known)).toEqual([]);
  expect(changesIn(known, now)).toEqual([
    ...["new:  /draw hint function", "new:  /web ink function"],
    ...["gone: /draw fill function", "gone: /skin ink function"],
  ]);
});
it("after two branches have added one in the same place, only their order is missing", () => {
  // git keeps the lines of both, one below the other: .gitattributes says so.
  const both = ["/draw each function", "/draw hint function", "/draw fill function"];
  const now = [...both].sort();
  expect(changesIn(both, now)).toEqual(["the same names, but not in their order"]);
  const page = withNames("# Names\n\n```text\n/draw each function\n```\n\nMore.\n", now);
  expect(page).toBe(`# Names\n\n\`\`\`text\n${now.join("\n")}\n\`\`\`\n\nMore.\n`);
  expect(namesOn(page)).toEqual(now);
});
