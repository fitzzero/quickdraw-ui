// The program is made of the text of another one. `browser/solid-picture.spec.ts` shows that it also draws the same.
import { expect, it } from "vitest";
import { SHAPE } from "#engine/shape";
import { PROGRAM as FLAT } from "#flesh/shader";
import { PROGRAM } from "#solid/shader";

it("knows all that a flat look needs, and reads one number more", () => {
  expect(PROGRAM.covers).toBe(FLAT);
  expect(PROGRAM.inputs?.slice(0, -1)).toEqual(FLAT.inputs);
  // The last number of the shape behind a box.
  expect(PROGRAM.inputs?.at(-1)).toEqual([(SHAPE + 9) * 4, "halves"]);
  const [flat, solid] = [FLAT, PROGRAM].map(({ vertex, fragment }) => vertex + fragment);
  for (const [, name] of (flat ?? "").matchAll(/^layout\(location = (\d+)\)/gm)) {
    expect(solid).toContain(`layout(location = ${name})`);
  }
});
