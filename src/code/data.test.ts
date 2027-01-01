// A drawing as data, and what comes along with it. And that no word which brings something along is forgotten there.
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { writeData } from "#code/index";
import { BRINGS } from "#engine/kits";

const treeOf = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};

it.each([
  ["a table", "Runs: table\n    Run: row, many\n      Who: text", "table", "bringTables"],
  ["a choice", "Size: choice", "choice", "bringChoices"],
  ["a slider", "Loud: slider", "slider", "bringSliders"],
])("brings along what %s needs", (_, box, door, bring) => {
  const tree = treeOf(`Home: screen\n  ${box}`);
  expect(writeData(tree)).toBe(
    `import { ${bring} } from "@fitzzero/quickdraw-ui/draw/${door}";\n${bring}();\nexport default ${JSON.stringify(tree)};\n`,
  );
});
it("brings nothing along for a drawing that needs nothing", () => {
  const tree = treeOf("Home: screen\n  Save: button");
  expect(writeData(tree)).toBe(`export default ${JSON.stringify(tree)};\n`);
});
it("finds one deep in a part, takes it from elsewhere, and says each thing once", () => {
  const tree = treeOf(
    "Home: screen\n  Save: button\nPanel: column\n  Sound: column\n    Inner: row\n      Loud: slider\n      Low: slider\n      Size: choice",
  );
  expect(writeData(tree, { from: "./draw" })).toBe(
    [
      'import { bringChoices } from "./draw/choice";',
      'import { bringSliders } from "./draw/slider";',
      "bringChoices();",
      "bringSliders();",
      `export default ${JSON.stringify(tree)};`,
      "",
    ].join("\n"),
  );
});

it("leaves every drawing here exactly as it is", async () => {
  const files = globSync(["drawings/*.ts", "demo/**/drawing.ts"]).sort();
  expect(files.length).toBeGreaterThan(6);
  for (const file of files) {
    const { default: tree } = (await import(resolve(file))) as { default: Tree };
    const [, data] = /^export default (.*);\n$/m.exec(writeData(tree)) ?? [];
    expect(data, file).toBe(JSON.stringify(tree));
  }
});

it("knows every word that brings something along, and an app has a door for each", async () => {
  const read = (path: string): string => readFileSync(path, "utf8");
  const words = [...read("src/draw/draw.ts").matchAll(/from "#(\w+)-kit"/g)].map(
    ([, word]) => word,
  );
  expect(words.sort(), "src/engine/kits.ts has the list").toEqual(Object.keys(BRINGS).sort());
  const { exports } = JSON.parse(read("package.json")) as { exports: Record<string, string> };
  for (const [word, bring] of Object.entries(BRINGS)) {
    const file = `src/draw/${word}.ts`;
    expect(exports[`./draw/${word}`], word).toBe(`./${file}`);
    expect(Object.keys((await import(resolve(file))) as object), file).toEqual([bring]);
    for (const player of ["web", "twin"]) {
      const all = read(`src/${player}/kits.ts`);
      expect(all, player).toContain(
        `import { bringThem as ${bring} } from "#${player}/${word}-kit"`,
      );
      expect(all, player).toContain(`\n  ${bring}();\n`);
    }
  }
});
