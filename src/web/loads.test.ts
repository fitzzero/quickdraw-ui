// What an app downloads that only shows pages.
import { build } from "esbuild";
import { expect, it } from "vitest";

/** All files that end up in it. */
async function loadedBy(file: string): Promise<readonly string[]> {
  const { metafile } = await build({
    ...{ entryPoints: [file], bundle: true, format: "esm", target: "es2022" },
    ...{ write: false, metafile: true },
  });
  return Object.keys(metafile.inputs);
}
it("loads nothing of a board", async () => {
  const files = await loadedBy("src/web/index.ts");
  expect(files).toContain("src/web/painter.ts");
  expect(files.filter((path) => path.includes("board") || path.includes("letters"))).toEqual([]);
});
it("loads nothing of a look with more than flat colors, while a page only has the bones", async () => {
  const files = await loadedBy("demo/chats/main.ts");
  expect(files).toEqual(expect.arrayContaining(["src/skin/bones.ts", "src/web/play.ts"]));
  expect(files.filter((path) => path.startsWith("src/flesh"))).toEqual([]);
  expect(await loadedBy("garden/office.ts")).toContain("src/flesh/shader.ts");
});
