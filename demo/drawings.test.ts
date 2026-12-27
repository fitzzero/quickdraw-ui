import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { DRAWINGS } from "./drawings";

it("has every drawing of this repository", () => {
  const files = readdirSync("drawings").map((file) => file.replace(".ts", ""));
  expect(Object.keys(DRAWINGS)).toEqual(expect.arrayContaining(files));
});
