// What an app downloads that only shows pages.
import { build, type Plugin } from "esbuild";
import { expect, it, vi } from "vitest";

// Each of these reads some hundred files.
vi.setConfig({ testTimeout: 60_000 });

/** All files that end up in it. What it only asks for later, with `import()`, isn't among them. */
async function loadedBy(file: string): Promise<readonly string[]> {
  const { metafile } = await build({
    ...{ entryPoints: [file], bundle: true, format: "esm", target: "es2022" },
    ...{ write: false, metafile: true, plugins: [withoutLater] },
  });
  return Object.keys(metafile.inputs);
}
const withoutLater: Plugin = {
  name: "without what comes later",
  setup: ({ onResolve }) =>
    onResolve({ filter: /./ }, ({ kind, path }) =>
      kind === "dynamic-import" ? { path, external: true } : undefined,
    ),
};
it("does nothing with a browser before somebody calls it, because a server loads the same files", async () => {
  const parts = await Promise.all([
    import("@fitzzero/quickdraw-ui/web"),
    import("@fitzzero/quickdraw-ui/web/board"),
    import("@fitzzero/quickdraw-ui/web/try"),
    import("@fitzzero/quickdraw-ui/web/lab"),
    import("@fitzzero/quickdraw-ui/lab"),
  ]);
  expect(parts.map((part) => Object.keys(part).length > 0)).not.toContain(false);
});
it("loads nothing of a board", async () => {
  const files = await loadedBy("src/web/index.ts");
  expect(files).toContain("src/web/painter.ts");
  expect(files.filter((path) => path.includes("board") || path.includes("letters"))).toEqual([]);
});
it("a board only asks for what runs a page once somebody wants to try one", async () => {
  const files = await loadedBy("src/web/board/index.ts");
  expect(files).toContain("src/web/board/trying.ts");
  expect(files.filter((path) => /web\/(try|play|twin)/.test(path))).toEqual([]);
  expect(await loadedBy("src/web/try.ts")).toContain("src/web/play.ts");
});
it("loads nothing of a look with more than flat colors, while a page only has the bones", async () => {
  const files = await loadedBy("demo/chats/main.ts");
  expect(files).toEqual(expect.arrayContaining(["src/skin/bones.ts", "src/web/play.ts"]));
  expect(files.filter((path) => /^src\/(flesh|solid)/.test(path))).toEqual([]);
  expect(await loadedBy("garden/office.ts")).toContain("src/flesh/shader.ts");
});
it("loads nothing of what code draws by itself, while no code does that", async () => {
  const isIt = (path: string): boolean => /^src\/(sketch|engine\/light)/.test(path);
  const [without, withOne] = await Promise.all([
    loadedBy("demo/chats/main.ts"),
    loadedBy("demo/meters/sketches.ts"),
  ]);
  expect(without.filter(isIt)).toEqual([]);
  expect(withOne.filter(isIt)).toEqual(
    expect.arrayContaining([
      "src/engine/light-shader.ts",
      "src/engine/lights.ts",
      "src/sketch/svg.ts",
    ]),
  );
});
it("loads nothing of a chart, while no code draws one", async () => {
  const isIt = (path: string): boolean => /^src\/(chart|scene)/.test(path);
  const [without, withOne] = await Promise.all([
    loadedBy("demo/meters/main.ts"),
    loadedBy("demo/charts/main.ts"),
  ]);
  expect(without.filter(isIt)).toEqual([]);
  expect(withOne.filter(isIt)).toEqual(
    expect.arrayContaining(["src/chart/live.ts", "src/chart/ring.ts", "src/scene/eye.ts"]),
  );
  // None of it needs a browser. So the same chart can run in another player.
  const chart = await loadedBy("src/chart/index.ts");
  expect(chart.filter((path) => path.startsWith("src/web"))).toEqual([]);
});
it("loads nothing of a scene, while no code draws one", async () => {
  // A chart looks at its lanes with the same eye, and needs nothing of what stands on a floor.
  const isIt = (path: string): boolean => /^src\/scene\/(town|ground|living|order)/.test(path);
  const [chart, scene, page] = await Promise.all([
    loadedBy("demo/charts/main.ts"),
    loadedBy("src/scene/index.ts"),
    loadedBy("demo/harbour/main.ts"),
  ]);
  expect(chart.filter(isIt)).toEqual([]);
  expect(scene).toEqual(expect.arrayContaining(["src/scene/town.ts", "src/scene/ground.ts"]));
  // It needs no chart, no browser and no board. So the same scene can stand in another player.
  expect(scene.filter((path) => /^src\/(chart|web|board)/.test(path))).toEqual([]);
  expect(page.filter((path) => /^src\/(web\/)?board/.test(path))).toEqual([]);
});
it("loads nothing of what watches a page, unless it watches", async () => {
  const [plain, watching] = await Promise.all(
    ["dinner", "chats"].map((name) => loadedBy(`demo/${name}/main.ts`)),
  );
  const OWN = [
    ...["blank", "checks", "odd"].map((name) => `src/engine/${name}.ts`),
    "src/web/checks.ts",
  ];
  expect(watching).toEqual(expect.arrayContaining(OWN));
  expect(plain?.filter((path) => OWN.includes(path))).toEqual([]);
});
it("loads nothing for things with a thickness, while its look has none", async () => {
  const [flat, solid] = await Promise.all([
    loadedBy("garden/office.ts"),
    loadedBy("garden/quickdraw.ts"),
  ]);
  expect(flat.filter((path) => path.startsWith("src/solid"))).toEqual([]);
  expect(solid).toContain("src/solid/shader.ts");
});
