// What an app downloads that only shows pages.
import { build, type BuildOptions, type Plugin } from "esbuild";
import { expect, it, vi } from "vitest";
import type { Tree } from "#bones/tree";
import { writeData } from "#code/index";
import { choiceKit, sliderKit, tableKit } from "#engine/kits";

// Each of these reads some hundred files.
vi.setConfig({ testTimeout: 60_000 });

/** All files that end up in its first script. What it only asks for later, with `import()`, isn't among them. */
const loadedBy = (file: string, how: BuildOptions = {}): Promise<readonly string[]> =>
  filesIn(file, { plugins: [withoutLater], ...how });
/** And those that only come after that. */
async function laterBy(file: string): Promise<readonly string[]> {
  const [first, all] = await Promise.all([loadedBy(file), filesIn(file)]);
  return all.filter((path) => !first.includes(path));
}
async function filesIn(file: string, how: BuildOptions = {}): Promise<readonly string[]> {
  const { metafile } = await build({
    ...{ entryPoints: [file], bundle: true, format: "esm", target: "es2022", write: false },
    ...how,
    metafile: true,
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
    import("@fitzzero/quickdraw-ui/web/pages"),
    import("@fitzzero/quickdraw-ui/lab"),
    // These bring along what the browser does for them.
    import("@fitzzero/quickdraw-ui/marks"),
    import("@fitzzero/quickdraw-ui/sketch"),
    import("@fitzzero/quickdraw-ui/chart"),
    import("@fitzzero/quickdraw-ui/scene"),
  ]);
  expect(parts.map((part) => Object.keys(part).length > 0)).not.toContain(false);
  const [{ KIT }, tables, choices, sliders] = await Promise.all([
    import("#kit"),
    import("@fitzzero/quickdraw-ui/draw/table"),
    import("@fitzzero/quickdraw-ui/draw/choice"),
    import("@fitzzero/quickdraw-ui/draw/slider"),
  ]);
  expect(KIT.player, "it's the browser's kit that runs here").toBeDefined();
  tables.bringTables();
  choices.bringChoices();
  sliders.bringSliders();
  expect(tableKit().player, "and so it is for tables").toBeDefined();
  expect(choiceKit().player, "and for choices").toBeDefined();
  expect(sliderKit().player, "and for sliders").toBeDefined();
});
it("loads what draws only behind the page, because the browser shows that by itself", async () => {
  const [first, later] = await Promise.all([
    loadedBy("demo/dinner/main.ts"),
    laterBy("demo/dinner/main.ts"),
  ]);
  const DRAWS = [
    ...["frame", "layout", "moves", "part", "places", "shader", "shape"].map(
      (name) => `src/engine/${name}.ts`,
    ),
    ...["engine", "gliding", "painter", "pen", "picture", "pictures", "read", "ruler", "tip"].map(
      (name) => `src/web/${name}.ts`,
    ),
  ];
  expect(later).toEqual(expect.arrayContaining(DRAWS));
  expect(first.filter((path) => DRAWS.includes(path))).toEqual([]);
  // All that somebody does on a page is in the first one. So is what reads aloud, and what looks for a translator: whoever needs that
  // doesn't see that something is missing.
  const NOW = ["aloud", "fields", "foreign", "hands", "onward", "stands", "tops", "twin"];
  expect(first).toEqual(expect.arrayContaining(NOW.map((name) => `src/web/${name}.ts`)));
});
it("loads nothing of a board", async () => {
  const files = await filesIn("src/web/index.ts");
  expect(files).toContain("src/web/painter.ts");
  expect(files.filter((path) => path.includes("board") || path.includes("letters"))).toEqual([]);
});
it("a board only asks for what runs a page once somebody wants to try one", async () => {
  const files = await loadedBy("src/web/board/index.ts");
  expect(files).toContain("src/web/board/trying.ts");
  expect(files.filter((path) => /web\/(try|play|twin)/.test(path))).toEqual([]);
  expect(await loadedBy("src/web/try.ts")).toContain("src/web/play.ts");
});
it("loads nothing of going from page to page, while an app has only one", async () => {
  const isIt = (path: string): boolean => path.startsWith("src/web/pages/");
  expect((await filesIn("src/web/index.ts")).filter(isIt)).toEqual([]);
  const several = await loadedBy("src/web/pages/index.ts");
  expect(several).toContain("src/web/pages/go.ts");
  // What draws a page still comes behind it, and nobody shows one of code yet.
  expect(
    several.filter((path) => /^src\/(web\/(painter|picture)|sketch|flesh)/.test(path)),
  ).toEqual([]);
});
it("loads nothing of a look with more than flat colors, while a page only has the bones", async () => {
  const files = await loadedBy("demo/chats/main.ts");
  expect(files).toEqual(expect.arrayContaining(["src/skin/bones.ts", "src/web/play.ts"]));
  expect(files.filter((path) => /^src\/(flesh|solid)/.test(path))).toEqual([]);
  expect(await loadedBy("garden/office.ts")).toContain("src/flesh/shader.ts");
});
/** The browser's half of what code draws. */
const HALF = ["behind", "fingers", "frames", "kit", "mend", "placing", "sketched", "telling"].map(
  (name) => `src/web/${name}.ts`,
);
it("loads nothing of what code draws by itself, while no code does that", async () => {
  const isIt = (path: string): boolean =>
    /^src\/(sketch|engine\/light)/.test(path) || HALF.includes(path);
  const [without, withOne] = await Promise.all([
    filesIn("demo/chats/main.ts"),
    loadedBy("demo/meters/sketches.ts"),
  ]);
  expect(without.filter(isIt)).toEqual([]);
  // With one, all of it is there from the first picture on.
  expect(withOne.filter(isIt)).toEqual(
    expect.arrayContaining([
      "src/engine/light-shader.ts",
      "src/engine/lights.ts",
      "src/sketch/svg.ts",
      ...HALF,
    ]),
  );
});
/** All that only a page with a table needs. */
const TABLE = [
  ...["engine/table", "twin/table", "twin/table-kit", "twin/roles", "web/table-kit", "web/tables"],
  "web/row-sizes",
].map((name) => `src/${name}.ts`);
it("loads nothing of a table, while no drawing says the word", async () => {
  const [without, withOne, forAnother] = await Promise.all([
    // The word stands in the same file as all others. So a bundler has to see that nothing is lost without it.
    codeOf("demo/dinner/main.ts"),
    codeOf("demo/moorings/main.ts"),
    forAnotherPlayer("demo/moorings/drawing.ts"),
  ]);
  expect(TABLE.filter((path) => without.has(path))).toEqual([]);
  expect(TABLE.filter((path) => !withOne.has(path))).toEqual([]);
  expect(forAnother).toContain("src/twin/table.ts");
  expect(forAnother.filter((path) => path.startsWith("src/web"))).toEqual([]);
});
/** All that only a page needs on which somebody chooses one out of a list. */
const CHOICE = [
  ...["engine/choice-cells", "engine/options", "twin/choice", "twin/choice-kit", "web/choice-kit"],
  ...["web/choices", "web/choice-list", "web/choice-state"],
].map((name) => `src/${name}.ts`);
it("loads nothing of a choice, while no drawing says the word", async () => {
  const [without, withOne, forAnother] = await Promise.all([
    codeOf("demo/dinner/main.ts"),
    codeOf("browser/choice-app.ts"),
    forAnotherPlayer("drawings/settings.ts"),
  ]);
  expect(CHOICE.filter((path) => without.has(path))).toEqual([]);
  expect(CHOICE.filter((path) => !withOne.has(path))).toEqual([]);
  expect(forAnother).toContain("src/twin/choice.ts");
  expect(forAnother.filter((path) => path.startsWith("src/web"))).toEqual([]);
});
/** All that only a page needs on which somebody pulls a knob. */
const SLIDER = [
  ...["engine/slider", "skin/slider", "twin/slider", "twin/slider-kit", "web/slider-kit"],
  "web/sliders",
].map((name) => `src/${name}.ts`);
it("loads nothing of a slider, while no drawing says the word", async () => {
  const [without, withOne, forAnother] = await Promise.all([
    codeOf("demo/dinner/main.ts"),
    codeOf("browser/slider-app.ts"),
    forAnotherPlayer("drawings/settings.ts"),
  ]);
  expect(SLIDER.filter((path) => without.has(path))).toEqual([]);
  expect(SLIDER.filter((path) => !withOne.has(path))).toEqual([]);
  expect(forAnother).toContain("src/twin/slider.ts");
  expect(forAnother.filter((path) => path.startsWith("src/web"))).toEqual([]);
});
it("gives each page of an app whose drawings are data what its own drawing needs, and nothing that another one does", async () => {
  const filled = (drawing: string): string => `
    import { fill } from "@fitzzero/quickdraw-ui/draw/fill";
    import { bones } from "@fitzzero/quickdraw-ui/skin";
    import { play } from "@fitzzero/quickdraw-ui/web";
    import Drawing from "./${drawing}";
    play(document.body, fill(Drawing, Drawing.boxes[0].name, {}), { skin: bones });`;
  const pages: Readonly<Record<string, string>> = {
    tabled: filled("demo/moorings/drawing.ts"),
    chosen: filled("drawings/settings.ts"),
    plain: filled("demo/dinner/drawing.ts"),
    marked: `${filled("demo/dinner/drawing.ts")}
      import { bold, code, link, words } from "@fitzzero/quickdraw-ui/draw/text";
      console.log(words(bold("See "), code("bun"), link("the plan", "/plans/7")));`,
    // This one draws by itself, so it takes all words there are.
    drawn: `
      import * as draw from "@fitzzero/quickdraw-ui/draw";
      export { openLab } from "@fitzzero/quickdraw-ui/web/lab";
      console.log(draw);`,
  };
  const asData: Plugin = {
    name: "drawings as data",
    setup: ({ onLoad }) =>
      onLoad({ filter: /\/(demo\/\w+\/drawing|drawings\/\w+)\.ts$/ }, async ({ path }) => {
        const { default: tree } = (await import(path)) as { default: Tree };
        return { contents: writeData(tree) };
      }),
  };
  const asPages: Plugin = {
    name: "the code of each page",
    setup: ({ onResolve, onLoad }) => {
      onResolve({ filter: /^page:/ }, ({ path }) => ({ path: path.slice(5), namespace: "page" }));
      onLoad({ filter: /./, namespace: "page" }, ({ path }) => ({
        contents: pages[path],
        resolveDir: ".",
      }));
    },
  };
  const { metafile } = await build({
    entryPoints: Object.keys(pages).map((out) => ({ in: `page:${out}`, out })),
    ...{ bundle: true, format: "esm", target: "es2022", write: false, outdir: "pages" },
    ...{ splitting: true, metafile: true, plugins: [asPages, asData, withoutLater] },
  });
  /** All of which something is in this script, or in one that it can't begin without. */
  const filesOf = (script: string, known = new Set<string>()): readonly string[] => {
    const one = metafile.outputs[script];
    if (!one || known.has(script)) {
      return [];
    }
    known.add(script);
    return [
      ...Object.entries(one.inputs).flatMap(([path, { bytesInOutput }]) =>
        bytesInOutput > 0 ? path : [],
      ),
      ...one.imports.flatMap(({ path }) => filesOf(path, known)),
    ];
  };
  /** What puts a drawing in order and finds the mistakes in it, behind the words themselves. */
  const WORDS = ["src/draw/draw.ts", "src/bones/resolve.ts"];
  const MARKS = "src/marks/words.ts";
  const ASKED = [...TABLE, ...CHOICE, ...SLIDER, ...WORDS, MARKS];
  const has = Object.fromEntries(
    Object.keys(pages).map((name) => {
      const files = filesOf(`pages/${name}.js`);
      expect(files, name).toEqual(expect.arrayContaining(["src/draw/fill.ts", "src/web/play.ts"]));
      return [name, ASKED.filter((path) => files.includes(path))];
    }),
  );
  expect(has).toEqual({
    tabled: TABLE,
    chosen: [...CHOICE, ...SLIDER],
    plain: [],
    marked: [MARKS],
    drawn: ASKED,
  });
});
/** The files of which something is left in the first script. */
async function codeOf(file: string): Promise<ReadonlySet<string>> {
  const { metafile } = await build({
    ...{ entryPoints: [file], bundle: true, format: "esm", target: "es2022", write: false },
    ...{ metafile: true, plugins: [withoutLater] },
  });
  const inputs = Object.values(metafile.outputs).flatMap((one) => Object.entries(one.inputs));
  return new Set(inputs.flatMap(([path, { bytesInOutput }]) => (bytesInOutput > 0 ? path : [])));
}
/** None of these needs a browser, so the same chart can run in another player. That one only puts its own half in the place of ours. */
const forAnotherPlayer = (file: string): Promise<readonly string[]> =>
  loadedBy(file, { conditions: ["types"] });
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
  const chart = await forAnotherPlayer("src/chart/index.ts");
  expect(chart).toContain("src/sketch/kit.ts");
  expect(chart.filter((path) => path.startsWith("src/web"))).toEqual([]);
});
it("loads nothing of a scene, while no code draws one", async () => {
  // A chart looks at its lanes with the same eye, and needs nothing of what stands on a floor.
  const isIt = (path: string): boolean => /^src\/scene\/(town|ground|living|order)/.test(path);
  const [chart, scene, page] = await Promise.all([
    loadedBy("demo/charts/main.ts"),
    forAnotherPlayer("src/scene/index.ts"),
    loadedBy("demo/harbour/main.ts"),
  ]);
  expect(chart.filter(isIt)).toEqual([]);
  expect(scene).toEqual(expect.arrayContaining(["src/scene/town.ts", "src/scene/ground.ts"]));
  // It needs no chart and no board either.
  expect(scene.filter((path) => /^src\/(chart|web|board)/.test(path))).toEqual([]);
  expect(page.filter((path) => /^src\/(web\/)?board/.test(path))).toEqual([]);
});
/** All files of which something is in the scripts of an app. The door for drawings names more of them than an app takes along. */
async function takenBy(file: string, how: BuildOptions = {}): Promise<readonly string[]> {
  const { metafile } = await build({
    ...{ entryPoints: [file], bundle: true, format: "esm", target: "es2022", write: false },
    ...how,
    metafile: true,
  });
  return Object.values(metafile.outputs).flatMap(({ inputs }) =>
    Object.entries(inputs).flatMap(([path, { bytesInOutput }]) => (bytesInOutput > 0 ? path : [])),
  );
}
it("loads nothing for words that stand out in a text, while no code has any", async () => {
  const isIt = (path: string): boolean =>
    /^src\/(marks\/|web\/(marked|marks-kit|strips))/.test(path);
  const [without, withSome, elsewhere] = await Promise.all([
    takenBy("demo/dinner/main.ts"),
    takenBy("browser/marks-app.ts", { plugins: [withoutLater] }),
    // None of it needs a browser but the half of the player, so another one can put its own in that place.
    takenBy("src/marks/words.ts", { conditions: ["types"] }),
  ]);
  expect(without).toContain("src/draw/fill.ts");
  expect(without.filter(isIt)).toEqual([]);
  expect(withSome.filter(isIt)).toEqual(
    expect.arrayContaining(["src/marks/css.ts", "src/web/marked.ts", "src/web/strips.ts"]),
  );
  // Whoever writes such words by themselves needs nobody who reads what people type.
  expect(elsewhere).toContain("src/marks/look.ts");
  expect(elsewhere).not.toContain("src/marks/typed.ts");
  expect(elsewhere.filter((path) => path.startsWith("src/web"))).toEqual([]);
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
