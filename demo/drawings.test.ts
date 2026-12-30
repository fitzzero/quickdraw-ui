import { globSync, readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";
import { readCode } from "#code/index";
import { DRAWINGS } from "./drawings";

it("has every drawing of this repository", () => {
  const files = readdirSync("drawings").map((file) => file.replace(".ts", ""));
  expect(Object.keys(DRAWINGS)).toEqual(expect.arrayContaining(files));
});

it("has nothing in any of them that is gone once a tool writes the file, such as a remark", () => {
  const files = globSync(["drawings/*.ts", "demo/**/drawing.ts", "browser/**/drawing.ts"]);
  expect(files.length).toBeGreaterThan(20);
  const lost = files.flatMap((file) =>
    readCode(ts, readFileSync(file, "utf8")).wrong.map(
      ({ line, what }) => `${file}:${line} ${what}`,
    ),
  );
  expect(lost).toEqual([]);
});
