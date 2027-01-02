import { execFileSync } from "node:child_process";
import {
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve as resolvePath } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { expect, it } from "vitest";
import { entryAt } from "#bones/address";
import { resolve } from "#bones/resolve";
import { statesWithin } from "#bones/shown-as";
import { TAKES } from "#bones/takes";
import {
  type Arrow,
  asOf,
  type Box,
  entries,
  equal,
  KINDS,
  type Lines,
  PLACES,
  SIDES,
  type Tree,
} from "#bones/tree";
import { readCode, writeCode } from "#code/index";
import * as drawWords from "#draw/index";

/** Runs a generated drawing file with `@fitzzero/quickdraw-ui/draw`, without loading anything else. */
function runDrawing(code: string): Tree {
  const body = code
    .replace(/^import[\s\S]*?from "[^"]*";/, "")
    .replace("export default drawing(", "drawing(");
  return runInNewContext(body, { ...drawWords }) as Tree;
}

/** Deterministic PRNG (mulberry32) so every run checks the exact same 2,000 drawings. */
function mulberry(start: number): () => number {
  let seed = start | 0;
  return (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = [
  "Save",
  "Head",
  "List",
  "Chat row",
  "row",
  "rest",
  "many",
  "scrolls",
  "first",
  "last",
  "only in",
  "over Home",
  "not many",
  "same as",
  "3D model",
  "12 wide",
  "390 x 844",
  "toString",
  "constructor",
  "__proto__",
  "Ada & Ben",
  "100%",
  "A-B",
  "x>y",
  "(x)",
  "`tick`",
  "${x}",
  "日本",
  "ß",
  "it's",
  "#1",
  "@home",
  "button",
  "screen",
  "into",
  "after Save",
  "é",
  "🙂",
  "a_b",
  "$x",
  "A  B",
  "- dash",
  "1) one",
  "true",
  "null",
  "a=b",
  "a;b",
  "[x]",
  "{x}",
  "~",
  "?",
  "!",
] as const;

const STATES = [...NAMES, "0", "1", "2", "10"] as const;

const SAID = [
  "Save",
  'Say "hi"',
  "You don't have any chats yet.",
  "one, two",
  "a: b",
  "x -> y",
  "line\nbreak",
  "back\\slash",
  "\\",
  '"',
  "'",
  "",
  " ",
  "${x}",
  "`",
  "tab\there",
  "ü 日本 🙂",
  "// not a remark",
  "/* no */",
  "ends with \\",
  '"quoted"',
  'a\\"b',
  '""\\\'',
  "\u2028",
] as const;

const DOES = [
  "",
  "opens",
  "goes there: now",
  "a -> b",
  'says "hi", then stops',
  "it's",
  "two  spaces",
] as const;

/** The drawing without the states that a part doesn't know. A compiler would refuse those. */
function known(tree: Tree): Tree {
  const go = (list: readonly Box[]): readonly Box[] =>
    list.map((box) => {
      const { as: _as, ...others } = box;
      const part = entryAt(tree, box.same ?? "")?.box;
      const states = part && statesWithin(tree, part);
      const own = asOf(box).every((state) => states?.has(state)) ? box : others;
      return own.inside ? { ...own, inside: go(own.inside) } : own;
    });
  return { ...tree, boxes: go(tree.boxes) };
}
function makeGenerator(seed: number): () => Tree {
  const next = mulberry(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const chance = (part: number): boolean => next() < part;
  const upTo = (count: number): number => 1 + Math.floor(next() * count);

  const randomLines = (): Lines => (chance(0.5) ? upTo(9) : { upTo: upTo(9) });
  const randomWay = (fact: string): true | "from the end" =>
    fact === "scrolls" && chance(0.5) ? "from the end" : true;
  const randomTyping = (): Omit<Box, "name"> => ({
    ...(chance(0.6) && { lines: randomLines() }),
    ...(chance(0.5) && { takes: pick(TAKES) }),
  });
  const randomChoice = (out: Record<string, unknown>): void => {
    if (chance(0.25)) {
      out["several"] = true;
    }
    if (!out["row"] && chance(0.25)) {
      out["takes"] = "search";
    }
  };
  const randomFacts = (depth: number): Omit<Box, "name"> => {
    const out: Record<string, unknown> = {};
    if (chance(0.6)) {
      const nonScreen = KINDS.filter((kind) => kind !== "screen");
      out["kind"] = pick(nonScreen);
      if (chance(0.5)) {
        out["words"] = pick(SAID);
        if (chance(0.3)) {
          out["example"] = true;
        }
      }
    }
    for (const fact of ["row", "table", "rest", "many", "scrolls", "placed"]) {
      if (chance(0.15)) {
        out[fact] = randomWay(fact);
      }
    }
    for (const fact of ["wide", "high", "thick"]) {
      if (chance(0.15)) {
        out[fact] = upTo(2000);
      }
    }
    if (out["kind"] === "field") {
      Object.assign(out, randomTyping());
    } else if (out["kind"] === "choice") {
      randomChoice(out);
    }
    if (chance(0.15)) {
      out["at"] = pick(PLACES);
    }
    if (chance(0.1)) {
      out["turned"] = upTo(180) * (chance(0.5) ? 1 : -1);
    }
    if (depth > 0 && chance(0.25)) {
      out["onlyIn"] = pick(STATES);
    }
    return out as Omit<Box, "name">;
  };

  const randomBoxes = (depth: number, count: number): Box[] =>
    Array.from({ length: count }, (): Box => {
      const name = pick(NAMES);
      const inside = depth < 4 && chance(0.45) ? randomBoxes(depth + 1, upTo(4)) : [];
      const own =
        depth === 0 && chance(0.6)
          ? {
              kind: "screen" as const,
              wide: 390,
              high: 844,
              ...(chance(0.3) ? { words: pick(SAID) } : {}),
            }
          : randomFacts(depth);
      return {
        name,
        ...own,
        ...(own.kind && chance(0.15) ? { words: name } : {}),
        ...(inside.length > 0 ? { inside } : {}),
      };
    });

  const addPointers = (raw: Tree): Tree => {
    const paths = entries(raw).map(({ path }) => path);
    const isFilled = ({ kind }: Box): boolean => kind === "field" || kind === "toggle";
    const fields = entries(raw).flatMap(({ path, box }) => (isFilled(box) ? [path] : []));
    const go = (list: readonly Box[], before: string): Box[] =>
      list.map((box) => {
        const path = before + box.name;
        const others = paths.filter((one) => one !== path && !one.startsWith(`${path}.`));
        const again = (): Pick<Box, "same" | "as"> => {
          const same = pick(others);
          const states = [...statesWithin(raw, entryAt(raw, same)?.box ?? { name: same })];
          const as = states.length > 0 && chance(0.7) && [...new Set([pick(states), pick(states)])];
          return { same, ...(as && { as }) };
        };
        const near = (): NonNullable<Box["near"]> =>
          Array.from({ length: upTo(2) }, () => ({
            side: pick(SIDES),
            to: pick(others),
            ...(chance(0.5) ? { by: upTo(500) } : {}),
          }));
        const more =
          others.length === 0
            ? {}
            : {
                ...(chance(0.1) ? { over: pick(others) } : {}),
                ...(chance(0.1) ? { near: near() } : {}),
                ...(!box.kind && !box.inside && chance(0.35) ? again() : {}),
              };
        const isFor = box.kind === "text" && fields.length > 0 && chance(0.7);
        const text = isFor
          ? { for: pick(fields), ...(chance(0.4) ? { onlyIn: "wrong" } : {}) }
          : undefined;
        const inside = box.inside ? { inside: go(box.inside, `${path}.`) } : {};
        return { ...box, ...more, ...text, ...inside };
      });
    const arrows =
      paths.length === 0
        ? []
        : Array.from(
            { length: Math.floor(next() * 5) },
            (): Arrow => ({ from: pick(paths), to: pick(paths), does: pick(DOES) }),
          );
    return { boxes: go(raw.boxes, ""), arrows };
  };

  return (): Tree => {
    while (true) {
      const candidate = addPointers({ boxes: randomBoxes(0, upTo(3)), arrows: [] });
      const { tree } = resolve(known(resolve(resolve(candidate).tree).tree));
      if (tree.boxes.length > 0) {
        return tree;
      }
    }
  };
}

/** Each name as a file has it. Two neighbors that would be the same one then aren't in any drawing in order. */
const largeIn = (tree: Tree): readonly string[] =>
  entries(tree).map(({ box: { name } }) =>
    name === "row" ? "A row" : name.replace(/^[a-z]/, (letter) => letter.toUpperCase()),
  );
/** All that a drawing says but for the names. What points to a box has its number here, so it has to go along with that one. */
function restOf(tree: Tree): unknown {
  const all = entries(tree);
  const at = new Map(all.map(({ path }, number) => [path, number]));
  const to = (path = ""): number | undefined => at.get(path);
  const boxes = all.map(({ parent, box: { name: _name, inside: _inside, ...facts } }) => ({
    ...{ ...facts, over: to(facts.over), same: to(facts.same), into: to(parent?.path) },
    for: to(facts.for),
    near: facts.near?.map((one) => ({ ...one, to: to(one.to) })),
  }));
  const arrows = tree.arrows.map((one) => JSON.stringify([to(one.from), to(one.to), one.does]));
  return { boxes, arrows: arrows.sort() };
}

it("reads and writes every drawing in drawings/ and every part to take byte for byte, matching the running file", async () => {
  const files = globSync(["drawings/*.ts", "demo/parts/*/drawing.ts"]).sort();
  expect(files.filter((file) => file.startsWith("drawings")).length).toBeGreaterThanOrEqual(3);
  expect(files.filter((file) => file.startsWith("demo")).length).toBeGreaterThanOrEqual(3);

  for (const file of files) {
    const full = resolvePath(file);
    const source = readFileSync(full, "utf8");
    const ran = ((await import(full)) as { default: Tree }).default;
    const read = readCode(ts, source);

    expect(read.wrong, file).toEqual([]);
    expect(equal(read.tree, ran), file).toBe(true);
    expect(read.tree, file).toEqual({ boxes: ran.boxes, arrows: ran.arrows });
    expect(writeCode(read.tree), file).toBe(source);
  }
});

it("keeps integer, prototype, and backslash-quote edge cases intact through code and runtime", () => {
  const tricky = resolve({
    boxes: [
      {
        name: "Home",
        kind: "screen",
        wide: 390,
        high: 844,
        inside: [
          {
            name: "ByNumber",
            inside: [
              { name: "Second", kind: "text", words: 'a\\"b', onlyIn: "2" },
              { name: "First", kind: "text", words: '""\\\'', onlyIn: "1" },
            ],
          },
          {
            name: "ByProto",
            inside: [
              { name: "Safe", kind: "text", words: "ends with \\", onlyIn: "__proto__" },
              { name: "Str", kind: "text", words: "// not a remark", onlyIn: "toString" },
            ],
          },
          {
            name: "Stacked",
            inside: [
              { name: "Fast", kind: "text", words: "Wait", onlyIn: "loading" },
              { name: "Slow", kind: "text", words: "Still", onlyIn: ["loading", "slow"] },
            ],
          },
          {
            name: "LooseStacked",
            inside: [
              { name: "Always", kind: "text", words: "Here" },
              { name: "Both", kind: "text", words: "Both", onlyIn: ["loading", "slow"] },
            ],
          },
        ],
      },
    ],
    arrows: [],
  }).tree;

  const code = writeCode(tricky);
  const read = readCode(ts, code);
  const ran = runDrawing(code);

  expect(read.wrong).toEqual([]);
  expect(equal(read.tree, tricky)).toBe(true);
  expect(equal(ran, tricky)).toBe(true);
  expect(read.tree).toEqual(tricky);
});

it(
  "takes 2,000 random drawings to code, through running code, and back, and only small names are others",
  { timeout: 30_000 },
  () => {
    const nextTree = makeGenerator(1);
    for (let i = 0; i < 2000; i += 1) {
      const tree = nextTree();
      const code = writeCode(tree);
      const back = readCode(ts, code);
      expect(back.wrong, `drawing #${i}`).toEqual([]);
      expect(restOf(back.tree), `readCode #${i}\n${code}`).toEqual(restOf(tree));
      expect(
        entries(back.tree).map(({ box: { name } }) => name),
        `readCode #${i}\n${code}`,
      ).toEqual(largeIn(tree));
      const ran = runDrawing(code);
      expect(equal(ran, back.tree), `runDrawing #${i}\n${code}`).toBe(true);
    }
  },
);

it("writes files that compile and need no more than the formatter", { timeout: 30_000 }, () => {
  const nextTree = makeGenerator(42);
  const dir = mkdtempSync(join(tmpdir(), "quickdraw-code-"));
  try {
    // As in an app, which gets to the package by its name, and to nothing in there that hasn't got one.
    mkdirSync(join(dir, "node_modules/@fitzzero"), { recursive: true });
    symlinkSync(resolvePath("."), join(dir, "node_modules/@fitzzero/quickdraw-ui"), "dir");
    const all = Array.from({ length: 400 }, () => nextTree());
    // Few of them show a part always in one state.
    const always = all.filter((tree) => entries(tree).some(({ box }) => box.as !== undefined));
    const trees = [...all.slice(0, 40), ...always.slice(0, 12)];
    expect(trees).toHaveLength(52);
    const paths = trees.map((tree, index) => {
      const path = join(dir, `d${index}.ts`);
      writeFileSync(path, writeCode(tree));
      return path;
    });

    execFileSync(resolvePath("node_modules/.bin/oxfmt"), ["--write", ...paths], {
      encoding: "utf8",
    });

    for (const [index, path] of paths.entries()) {
      const formatted = readFileSync(path, "utf8");
      const back = readCode(ts, formatted);
      expect(back.wrong, `formatted #${index}`).toEqual([]);
      expect(restOf(back.tree), `formatted tree #${index}`).toEqual(restOf(trees[index] as Tree));
    }

    const program = ts.createProgram(paths, {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      // An app can want declarations of its files. Then each type of a chain needs a name that others can see.
      declaration: true,
    });
    const diagnostics = paths.flatMap((path) =>
      ts.getPreEmitDiagnostics(program, program.getSourceFile(path)),
    );
    expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "))).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("never executes arbitrary expressions or prototype properties when reading a file", () => {
  let touched = false;
  const globalTrap = globalThis as Record<string, unknown>;
  globalTrap["__qdTrap"] = (): void => {
    touched = true;
  };
  try {
    const hostile = [
      'import { box, drawing } from "@fitzzero/quickdraw-ui/draw";',
      "(__qdTrap as () => void)();",
      "export default drawing({",
      '  Evil1: box.constructor("__qdTrap()")(),',
      "  Evil2: box.toString(),",
      "  Evil3: box.valueOf,",
      "  __proto__: box,",
      "});",
    ].join("\n");

    const { wrong } = readCode(ts, hostile);
    expect(touched).toBe(false);
    expect(wrong.length).toBeGreaterThanOrEqual(4);
    expect(wrong.every(({ line }) => line >= 1)).toBe(true);
  } finally {
    delete globalTrap["__qdTrap"];
  }
});

type BadCase = [name: string, code: string, expectedLines: readonly number[], match: RegExp];
const badCases: readonly BadCase[] = [
  [
    "a remark in the file",
    `import { box, drawing } from "@fitzzero/quickdraw-ui/draw";\n// lost on save\nexport default drawing({\n  Home: box,\n});`,
    [2],
    /remark would be gone/,
  ],
  [
    "an extra statement outside drawing",
    `import { box, drawing } from "@fitzzero/quickdraw-ui/draw";\nconst spare = 1;\nexport default drawing({\n  Home: box,\n});`,
    [2],
    /holds nothing but its imports/,
  ],
  [
    "CommonJS export equals",
    `import { box, drawing } from "@fitzzero/quickdraw-ui/draw";\nexport = drawing({ Home: box });`,
    [2],
    /holds nothing but its imports/,
  ],
  [
    "a misspelt start word",
    `export default drawing({\n  Save: buton("Save"),\n  Keep: box,\n});`,
    [2],
    /did you mean "button"/,
  ],
  [
    "a misspelt follow word",
    `export default drawing({\n  List: column.rest.scrols({ Hint: text("Hi") }),\n});`,
    [2],
    /did you mean "scrolls"/,
  ],
  [
    "same without an address",
    `export default drawing({\n  X: box,\n  A: same,\n  B: same(),\n  C: same(5),\n  D: same("X", "Y"),\n});`,
    [3, 4, 5, 6],
    /same/,
  ],
  [
    "a word without its brackets",
    `export default drawing({\n  Main: column.wide.rest,\n});`,
    [2],
    /"wide" needs a value in brackets/,
  ],
  [
    "wrong values in brackets",
    `export default drawing({\n  A: row.high("56"),\n  B: box.wide(),\n  C: box.turned(30),\n  D: box.at("midle"),\n  E: same("A").as(5),\n});`,
    [2, 3, 4, 5, 6],
    /can't take/,
  ],
  [
    "negative sizes and turns",
    `export default drawing({\n  A: box.wide(-10),\n  B: box.turned(-30, "left"),\n});`,
    [2, 3],
    /whole number above 0/,
  ],
  [
    "facts after the boxes",
    `export default drawing({\n  Main: column({ Hint: text("Hi") }).rest,\n});`,
    [2],
    /stands before its boxes/,
  ],
  [
    "empty or missing states",
    `export default drawing({\n  List: column.states(),\n});`,
    [2],
    /states needs an object/,
  ],
  [
    "duplicate names and broken arrows",
    `export default drawing({\n  Save: button("Save"),\n  Save: button("Again"),\n  Go: button("Go").to("Nowhere"),\n});`,
    [3, 4],
    /already there|no box is called/,
  ],
];

it.each(badCases)("reports %s with its exact line", (_, code, expectedLines, match) => {
  const { tree, wrong } = readCode(ts, code);
  expect(wrong.map(({ line }) => line)).toEqual(expectedLines);
  expect(wrong.some(({ what }) => match.test(what))).toBe(true);
  expect(resolve(tree).wrong).toEqual([]);
});

it("keeps a state that nobody has drawn yet, and says so with its line", () => {
  const { tree, wrong } = readCode(
    ts,
    `export default drawing({\n  Home: screen({\n    Side: same("Side").as("signed of"),\n  }),\n  Side: row({ Go: button.onlyIn("signed out") }),\n});`,
  );
  expect(wrong).toEqual([
    {
      ...{ line: 3, isHint: true },
      what: 'nothing in "Side" is only in "signed of". Did you mean "signed out"?',
    },
  ]);
  expect(tree.boxes[0]?.inside).toEqual([{ name: "Side", same: "Side", as: "signed of" }]);
});

it("keeps reading valid siblings when another box in the file is broken", () => {
  const code = [
    'import { box, button, drawing, screen } from "@fitzzero/quickdraw-ui/draw";',
    "export default drawing({",
    "  Home: screen.wide(390).high(844)({",
    '    Good: button("Good"),',
    '    Bad: buton("Bad"),',
    "    AlsoGood: box.high(40),",
    "  }),",
    "});",
  ].join("\n");

  const { tree, wrong } = readCode(ts, code);
  expect(wrong).toHaveLength(1);
  expect(wrong[0]?.line).toBe(5);
  expect(entries(tree).map(({ path }) => path)).toEqual([
    "Home",
    "Home.Good",
    "Home.Bad",
    "Home.AlsoGood",
  ]);
});

it("never throws on 750 spoiled or truncated files, and every mistake has a line", () => {
  const next = mulberry(7);
  const at = (length: number): number => Math.floor(next() * length);
  const marks = [":", '"', "'", ",", " -> ", "(", "}", ".", "\\", "\t", "//", "/*"] as const;

  const spoil = (text: string): string => {
    const rows = text.split("\n");
    const [from, to, size, letter] = [at(rows.length), at(rows.length), 1 + at(4), at(text.length)];
    const ways = [
      (): string => [...rows.slice(0, from), ...rows.slice(from + size)].join("\n"),
      (): string =>
        [...rows.slice(0, to), ...rows.slice(from, from + size), ...rows.slice(to)].join("\n"),
      (): string => text.slice(0, letter) + text.slice(letter + size),
      (): string => text.slice(0, letter) + (marks[at(marks.length)] ?? "") + text.slice(letter),
      (): string => text.slice(0, letter),
    ];
    return ways[at(ways.length)]?.() ?? text;
  };

  const folder = resolvePath("drawings");
  const sources = readdirSync(folder)
    .filter((file) => file.endsWith(".ts"))
    .sort()
    .map((file) => readFileSync(join(folder, file), "utf8"));

  for (const source of sources) {
    for (let i = 0; i < 250; i += 1) {
      let broken = source;
      for (let step = 1 + at(3); step > 0; step -= 1) {
        broken = spoil(broken);
      }
      const { tree, wrong } = readCode(ts, broken);
      expect(resolve(tree).wrong).toEqual([]);
      for (const item of wrong) {
        expect(item.line).toBeGreaterThanOrEqual(1);
      }
    }
  }
});

it("says which TypeScript it needs, because the newest one has no parser for others", () => {
  const newest = { version: "7.1.2" } as unknown as typeof ts;
  expect(() => readCode(newest, "")).toThrow(
    "readCode needs the parser of TypeScript 5 or 6, and 7.1.2 has none for JavaScript: npm install typescript@6",
  );
});

it("keeps typescript out of the runtime code of src/code", () => {
  for (const file of ["src/code/index.ts", "src/code/read.ts", "src/code/write.ts"]) {
    const source = readFileSync(resolvePath(file), "utf8");
    const imports = source.match(/^import .*from ["']typescript["'];$/gm) ?? [];
    for (const line of imports) {
      expect(line.startsWith("import type ")).toBe(true);
    }
  }
});

it("reads and writes a slider, and leaves out words that nobody would see on it", () => {
  const tree = drawWords.drawing({
    Sound: drawWords.screen({
      "Loud label": drawWords.text("Loudness").for("Loud"),
      Loud: drawWords.slider.wide(200),
      Dead: drawWords.slider.disabled,
    }),
  });
  const code = writeCode(tree);
  expect(code).toMatch(/import \{[^}]*\bslider\b/);
  expect(code).toContain("Loud: slider.wide(200)");
  expect(code).toContain("Dead: slider.disabled");
  const read = readCode(ts, code);
  expect(read.wrong).toEqual([]);
  expect(equal(read.tree, tree)).toBe(true);
  const [first, ...others] = readCode(
    ts,
    code.replace("slider.wide(200)", 'slider("Loudness").wide(200)'),
  ).wrong;
  expect(first?.what).toContain("a slider shows no words");
  expect(others).toEqual([]);
});

it("reads and writes open choices with example options and ticks byte for byte", () => {
  const tree = drawWords.drawing({
    Booking: drawWords.screen({
      Size: drawWords.choice("Small", "Medium", "Large").row,
      Extras: drawWords.choice("Breakfast", "Parking").column.several,
      Tags: drawWords.choice.several,
      Who: drawWords.choice("A name").takes("search"),
      Guests: drawWords.choice("Names", "Ada", "Ben").takes("search").several,
      Packed: drawWords.tick("Packed").on,
      Locked: drawWords.tick.disabled,
    }),
  });
  const code = writeCode(tree);
  expect(code).toContain('Size: choice("Small", "Medium", "Large").row');
  expect(code).toContain('Extras: choice("Breakfast", "Parking").column.several');
  expect(code).toContain("Tags: choice.several");
  expect(code).toContain('Who: choice("A name").takes("search")');
  expect(code).toContain('Guests: choice("Names", "Ada", "Ben").takes("search").several');
  expect(code).toContain('Packed: tick("Packed").on');
  const read = readCode(ts, code);
  expect(read.wrong).toEqual([]);
  expect(equal(read.tree, tree)).toBe(true);
  expect(writeCode(read.tree)).toBe(code);
});

it('round-trips for("Mail") when a page repeats a same-named field part', () => {
  const tree = drawWords.drawing({
    Join: drawWords.screen({
      "Mail label": drawWords.text("E-mail").for("Mail"),
      Mail: drawWords.same("Mail"),
      "Mail mistake": drawWords.text("No").for("Mail").onlyIn("wrong"),
    }),
    Mail: drawWords.field.takes("email"),
  });
  const code = writeCode(tree);
  expect(code).toContain('"Mail label": text("E-mail").for("Mail")');
  expect(code).toContain('"Mail mistake": text("No").for("Mail").onlyIn("wrong")');
  const read = readCode(ts, code);
  expect(read.wrong).toEqual([]);
  expect(equal(read.tree, tree)).toBe(true);
  expect(entryAt(read.tree, "Join.Mail label")?.box.for).toBe("Join.Mail");
  expect(entryAt(read.tree, "Join.Mail mistake")?.box.for).toBe("Join.Mail");
  expect(writeCode(read.tree)).toBe(code);
});

it("round-trips lines and linesUpTo on title, text, button, link, and field with canonical normalization", () => {
  const tree = drawWords.drawing({
    Chat: drawWords.screen({
      Bar: drawWords.row.high(64)({
        Title: drawWords.title("Weekend trip to the lighthouse").example.rest.linesUpTo(1),
        Action: drawWords.button("Open settings").lines(2),
      }),
      Body: drawWords.text("Milk, eggs, bread, coffee").example.lines(3),
      More: drawWords.link("Read more").linesUpTo(1),
      Fixed: drawWords.field("Bio").lines(3),
      Grows: drawWords.field("Note").linesUpTo(3),
    }),
  });
  const code = writeCode(tree);
  expect(code).toContain('Title: title("Weekend trip to the lighthouse").example.rest.lines(1)');
  expect(code).toContain('Action: button("Open settings").linesUpTo(2)');
  expect(code).toContain('Body: text("Milk, eggs, bread, coffee").example.linesUpTo(3)');
  expect(code).toContain('More: link("Read more").lines(1)');
  expect(code).toContain('Fixed: field("Bio").lines(3)');
  expect(code).toContain('Grows: field("Note").linesUpTo(3)');
  const read = readCode(ts, code);
  expect(read.wrong).toEqual([]);
  expect(equal(read.tree, tree)).toBe(true);
  expect(writeCode(read.tree)).toBe(code);
});
