// What an app downloads that only shows pages.
import { build } from "esbuild";
import { expect, it } from "vitest";

it("loads nothing of a board", async () => {
  const { metafile } = await build({
    ...{ entryPoints: ["src/web/index.ts"], bundle: true, format: "esm", target: "es2022" },
    ...{ write: false, metafile: true },
  });
  const files = Object.keys(metafile.inputs);
  expect(files).toContain("src/web/painter.ts");
  expect(files.filter((path) => path.includes("board") || path.includes("letters"))).toEqual([]);
});
