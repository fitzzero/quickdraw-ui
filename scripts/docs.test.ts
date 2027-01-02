// What README.md and the pages in docs/ tell somebody who knows nothing else. So all of it has to be true: every link leads
// somewhere, the compiler takes all code, and the small app is the one in demo/dinner that a browser test opens.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  globSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { writeText } from "#bones/text";
import EveryInput from "../drawings/every-input";
import { Compiler } from "./compiler";
import { appOn, blocksIn, codeOn, filesOn } from "./examples";
import { namesOn, PAGE } from "./names/doors";
import { pack } from "./package/pack";
import { weigh } from "./size/weigh";

// The compiler reads some hundred files here, and npm copies as many.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Paths = Readonly<Record<string, string>>;
const read = (path: string): string => readFileSync(path, "utf8");
const README = read("README.md");
const DOCS = readdirSync("docs")
  .filter((name) => name.endsWith(".md"))
  .map((name) => `docs/${name}`);
/** Every page of this repository that somebody has written. */
const PAGES = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "*.md"], {
  encoding: "utf8",
})
  .trim()
  .split("\n")
  .filter((path) => /^(?!\.)|^\.claude\/rules\//.test(path) && existsSync(path));
/** Exactly the files that npm takes out of a repository on GitHub. */
const PACKED = pack(".", "--dry-run").files.map(({ path }) => path);

/** Around code that has such a fence itself, there is a longer one. */
const withoutBlocks = (page: string): string => page.replaceAll(/^(`{3,})[\s\S]*?^\1$/gm, "");
const withoutCode = (page: string): string => withoutBlocks(page).replaceAll(/`[^`\n]*`/g, "");

describe("links", () => {
  /** As GitHub makes the address of a heading. */
  const slugOf = (heading: string): string =>
    heading
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
      .trim()
      .replaceAll(/\s/g, "-");
  const headingsIn = (path: string): readonly string[] =>
    [...withoutBlocks(read(path)).matchAll(/^#+ (.+)$/gm)].map(([, says = ""]) => slugOf(says));
  const linksIn = (page: string): readonly string[] => [
    ...[...withoutCode(page).matchAll(/\]\(([^)\s]+)\)/g)].map(([, to = ""]) => to),
    ...[...page.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map(([, to = ""]) => to),
  ];

  /** This repository on GitHub. An app only has the package, so there a link to any other file begins like this. */
  const OURS = "https://github.com/fitzzero/quickdraw-ui/blob/main/";
  /** The file that a link leads to. Nothing, when that is another site, or what a bundler makes. */
  function targetOf(path: string, to: string): string | undefined {
    const [file = ""] = to.split("#");
    if (file.startsWith(OURS)) {
      return file.slice(OURS.length);
    }
    const isElsewhere = /^\w+:/.test(to) || /^\/?(main|lab)\.js$/.test(to);
    return isElsewhere ? undefined : file === "" ? path : join(dirname(path), file);
  }

  it.each(PAGES)("in %s all lead somewhere", (path) => {
    const lost = linksIn(read(path)).filter((to) => {
      const [target, heading] = [targetOf(path, to), to.split("#")[1]];
      const isThere = (file: string): boolean =>
        existsSync(file) && (heading === undefined || headingsIn(file).includes(heading));
      return target !== undefined && !isThere(target);
    });
    expect(lost).toEqual([]);
  });

  it("lead from a page of the package only to what is in there as well", () => {
    const lost = PACKED.filter((path) => path.endsWith(".md")).flatMap((path) =>
      linksIn(read(path)).flatMap((to) => {
        const target = to.startsWith(OURS) ? undefined : targetOf(path, to);
        // The README says that the pictures aren't.
        const isThere = target === undefined || /^docs\/pictures\//.test(target);
        return isThere || PACKED.includes(target) ? [] : [`${path}: ${to}`];
      }),
    );
    expect(lost, `an app doesn't have these files, so write ${OURS}…`).toEqual([]);
  });

  it("to the lab lead to a page in demo/", () => {
    const all = PAGES.flatMap((path) => [
      ...read(path).matchAll(
        /(?:http:\/\/localhost:3061|https:\/\/fitzzero\.github\.io\/quickdraw-ui)\/?([\w/]*)/g,
      ),
    ]);
    expect(all.length).toBeGreaterThan(5);
    const lost = all.filter(([, page = ""]) => !existsSync(join("demo", page, "index.html")));
    expect(lost.map(([address]) => address)).toEqual([]);
  });

  it("lead from the README to every page in docs/", () => {
    const others = (path: string): readonly (string | undefined)[] =>
      linksIn(read(path))
        .map((to) => targetOf(path, to))
        .filter((target) => target !== path);
    const found = new Set(["README.md", ...DOCS].flatMap(others));
    expect(DOCS.filter((path) => !found.has(path))).toEqual([]);
  });
});

describe("the small app", () => {
  const FILES = ["drawing.ts", "main.ts", "index.html"];
  const [drawing = "", main = "", html = "", start = ""] = blocksIn(
    README.slice(README.indexOf("## Use it in an app")),
  ).map(([, code]) => code);

  it("is the one in demo/dinner, to the letter", () => {
    expect([drawing, main, html]).toEqual(FILES.map((name) => read(`demo/dinner/${name}`)));
    FILES.forEach((name) => expect(README).toContain(`\`${name}\``));
  });
  it("takes 60 lines, with the commands that start it", () => {
    const lines = [drawing, main, html, start].join("").trimEnd().split("\n");
    expect(start).toContain("npx --no-install quickdraw-ui dev");
    expect(lines.length).toBeLessThanOrEqual(60);
  });
});

describe("the app with several pages", () => {
  const files = filesOn(read("docs/develop.md"));

  it("has nothing but these files, and fewer than 60 lines of code beside its drawing", () => {
    expect(Object.keys(files)).toEqual([
      "package.json",
      "src/drawing.ts",
      "src/app.ts",
      "server.ts",
    ]);
    const code = [files["src/app.ts"], files["server.ts"]].join("");
    const lines = code.split("\n").filter((line) => line.trim() !== "");
    expect(read("docs/develop.md")).toContain(`${lines.length} lines of code beside its drawing`);
    expect(lines.length).toBeLessThan(60);
  });
  it("needs nothing that the package doesn't have", () => {
    const { scripts } = JSON.parse(files["package.json"] ?? "") as { scripts: Paths };
    const { bin } = JSON.parse(read("package.json")) as { bin: Paths };
    const programs = Object.values(scripts).map((line) => line.split(" ")[0] ?? "");
    expect([...new Set(programs)]).toEqual([...Object.keys(bin), "node"]);
    expect(Object.values(bin).filter((path) => !PACKED.includes(path))).toEqual([]);
  });
  it("calls quickdraw-ui through npx only with --no-install", () => {
    const bare = ["README.md", ...DOCS].filter((path) => /\bnpx\s+quickdraw-ui\b/.test(read(path)));
    expect(bare, "without --no-install, npx asks npm for an unscoped package").toEqual([]);
  });
});

describe("a page that a board fills", () => {
  const RULE = "overscroll-behavior: none;";

  it("says that a pull to the side never leaves it", () => {
    expect(read("docs/board.md")).toContain(`html { ${RULE} }`);
    const boards = globSync("demo/**/main.ts").filter((path) => read(path).includes("openBoard("));
    expect(boards.length).toBeGreaterThan(1);
    // Two of them stand side by side in frames, and the things in the garden lean toward a hand.
    const all = [...boards.map((path) => dirname(path)), "demo/together", "demo/garden"];
    const ofHtml = /^ *html(?:,\s*body)? \{([^}]*)\}/m;
    const without = all.filter(
      (path) => !ofHtml.exec(read(join(path, "index.html")))?.[1]?.includes(RULE),
    );
    expect(without).toEqual([]);
  });
});

describe("how large something is", () => {
  const [SMALL, LAB = ""] = [read("demo/dinner/main.ts"), codeOn(read("docs/lab.md"))[0]];
  const dressed = (door: "flesh" | "solid"): string => `${SMALL}
    import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
    import { dress as put } from "@fitzzero/quickdraw-ui/${door}";
    put(Drawing, asLook(bones));`;
  const MARKED = `${SMALL}
    import { bold, code, words } from "@fitzzero/quickdraw-ui/draw";
    console.log(words(bold("one"), code("two")));`;
  const TYPED = `${MARKED}
    import { marked } from "@fitzzero/quickdraw-ui/marks";
    console.log(marked("**one**"));`;
  const TABLED = `${SMALL}
    import { row, table } from "@fitzzero/quickdraw-ui/draw";
    console.log(table({ Head: row({}) }));`;
  const CHOSEN = `${SMALL}
    import { choice } from "@fitzzero/quickdraw-ui/draw";
    console.log(choice("Choose a size"));`;
  const PULLED = `${SMALL}
    import { slider } from "@fitzzero/quickdraw-ui/draw";
    console.log(slider);`;
  const BOARD = `
    import { alone } from "@fitzzero/quickdraw-ui/board";
    import { bones } from "@fitzzero/quickdraw-ui/skin";
    import { openBoard } from "@fitzzero/quickdraw-ui/web/board";
    openBoard(document.body, { wire: alone(), skin: bones });`;
  const SEVERAL = `${SMALL}
    import { pages } from "@fitzzero/quickdraw-ui/web/pages";
    pages({}, {});`;
  /** What somebody downloads at first, in KB. An `import()` comes later. */
  async function sizeOf(contents: string): Promise<number> {
    const { outputFiles } = await build({
      ...{ stdin: { contents, resolveDir: "demo/dinner", loader: "ts" }, write: false },
      ...{ bundle: true, minify: true, format: "esm", target: "es2022" },
      plugins: [
        {
          name: "without what comes later",
          setup: ({ onResolve }) =>
            onResolve({ filter: /./ }, ({ kind, path }) =>
              kind === "dynamic-import" ? { path, external: true } : undefined,
            ),
        },
      ],
    });
    return gzipSync(outputFiles[0]?.contents ?? "", { level: 9 }).byteLength / 1024;
  }
  // Two changes that are both fine alone can be too much together. So there is some room.
  it.each([
    ["the small app", "docs/speed.md", /is about (\S+) KB, compressed/, SMALL, "", 4],
    ["a dressed look", "docs/speed.md", /adds about (\S+) KB/, dressed("flesh"), SMALL, 1.5],
    ["with a thickness", "docs/speed.md", /(\S+) KB more/, dressed("solid"), dressed("flesh"), 1.5],
    ["words that stand out", "docs/speed.md", /in a text\*\* add about (\S+) KB/, MARKED, SMALL, 1],
    ["what people type", "docs/speed.md", /#what-people-type\) (\S+) KB more/, TYPED, MARKED, 1],
    ["a table", "docs/speed.md", /\*\*\[A table\]\S+ adds about (\S+) KB/, TABLED, SMALL, 1.5],
    ["a choice", "docs/speed.md", /\[a choice\]\S+ about (\S+) KB/, CHOSEN, SMALL, 0.5],
    ["a slider", "docs/speed.md", /\[a slider\]\S+ about (\S+) KB/, PULLED, SMALL, 0.5],
    [
      "several pages",
      "docs/speed.md",
      /\*\*Several pages\*\* are about (\S+) KB/,
      SEVERAL,
      SMALL,
      1,
    ],
    ["a board", "docs/speed.md", /\*\*A board\*\* is about (\S+) KB/, BOARD, "", 12],
    ["the lab", "docs/lab.md", /The lab is about (\S+) KB/, LAB, "", 5],
  ])("%s: %s says it", async (_, page, says, code, without, room) => {
    const size = (await sizeOf(code)) - (without === "" ? 0 : await sizeOf(without));
    const said = Number(says.exec(read(page))?.[1]);
    expect(Math.abs(size - said), `it's ${size.toFixed(1)} KB, and not ${said}`).toBeLessThan(room);
  });
  it("what draws the small app, and comes behind it: docs/speed.md says it", async () => {
    const { later } = await weigh({ entryPoints: ["demo/dinner/main.ts"] });
    const said = Number(/another (\S+) KB/.exec(read("docs/speed.md"))?.[1]);
    expect(Math.abs(later.compressed - said), `it's ${later.compressed} KB`).toBeLessThan(2);
  });
});

it("the pages have every function and every value that an app can import", () => {
  const pages = [README, ...DOCS.filter((path) => path !== PAGE).map(read)].join("\n");
  const lost = namesOn(read(PAGE)).filter((line) => {
    const [door, name = "", kind] = line.split(/\s+/);
    // Nobody promises what is behind that door, and a type says itself what it is.
    const isPromised = door !== "/unstable" && kind !== "type";
    return isPromised && !new RegExp(`\\b${name}\\b`).test(pages);
  });
  expect(lost, "whoever can call it has to find out what it does").toEqual([]);
});

describe("the code on a page", () => {
  /** What the examples of a page take for granted, and in which folder they would stand. */
  const KNOWN: Readonly<Record<string, readonly [folder: string, code: string]>> = {
    "docs/code.md": [
      "demo/chats",
      `import { play as start, type Playing } from "@fitzzero/quickdraw-ui/web";
       import type { Filled } from "@fitzzero/quickdraw-ui/draw";
       import type { Screen as Page, Setter as Sets } from "@fitzzero/quickdraw-ui/engine";
       import { bones } from "@fitzzero/quickdraw-ui/skin";
       import { play } from "@fitzzero/quickdraw-ui/web";
       interface Chat { readonly id: number; readonly name: string; readonly isOnline: boolean }
       interface State { readonly chats: readonly Chat[]; readonly draft: string }
       declare const toTop: (chats: readonly Chat[], id: number) => readonly Chat[];
       declare const server: {
         onChats: (then: (chats: readonly Chat[]) => void) => () => void;
         newChat: () => void;
       };
       declare const [person, ada]: readonly [{ photo: string; name: string }, Chat];
       declare const [id, set]: readonly [number, Sets<{ open: number | null }>];
       declare const [page, pageAt]: readonly [Playing, (address: string) => Filled];
       declare const [element, home]: readonly [HTMLElement, HTMLElement];
       declare const undo: () => void;
       declare const chats: Page<State>;
       declare const first: Fill<typeof Drawing, "Chats">;
       declare const expect: (what: string) => { toContain: (words: string) => void };
       start(element, chats, { skin: bones });`,
    ],
    "docs/looks.md": [
      "demo/dinner",
      `import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
       import { play } from "@fitzzero/quickdraw-ui/web";
       import type { Filled } from "@fitzzero/quickdraw-ui/draw";
       declare const [element, dinner]: readonly [HTMLElement, Filled];`,
    ],
    "docs/charts.md": [
      "demo/charts",
      `import type { Chart, Lane as Row } from "@fitzzero/quickdraw-ui/chart";
       import { button, drawing, each, fill, picture, row, screen, text } from "@fitzzero/quickdraw-ui/draw";
       import type { Setter } from "@fitzzero/quickdraw-ui/engine";
       interface Now { readonly path: readonly string[]; readonly view: object }
       declare const [lanes, history]: readonly [readonly Row[], Chart];
       declare const lanesIn: (path: readonly string[]) => readonly Row[];
       declare const [state, set]: readonly [Now, Setter<Now>];
       const Power = drawing({
         Power: screen({
           At: text("13:10").example,
           Front: button("Front"),
           History: picture.rest,
           Lane: button.many.placed,
           Mark: text.many.placed,
         }),
       });
       const Focus = drawing({
         Focus: screen({ Stage: row({ Lane: button.many.placed, Mark: text.many.placed }) }),
       });`,
    ],
    "docs/scenes.md": [
      "demo/harbour",
      `import { box, button, column, drawing, fill, type Filled, row, screen, text } from "@fitzzero/quickdraw-ui/draw";
       import type { Plot as Place, Tower } from "@fitzzero/quickdraw-ui/scene";
       interface Work extends Pick<Tower, "id" | "name" | "kind" | "on"> {
         readonly tons: number;
         readonly power: number;
       }
       interface State { readonly work: readonly Work[]; readonly chosen: string | undefined }
       declare const [plots, towers]: readonly [readonly Place[], readonly Tower[]];
       const Harbour = drawing({
         Overview: screen({
           Front: button("Front"),
           Stage: column.rest({
             Words: row({ Thing: button.many.placed, Plot: text.many.placed }),
             Air: box.rest,
           }),
         }),
       });`,
    ],
    "docs/hosts.md": [
      "demo/dinner",
      "declare const app: { readonly use: (sends: ReturnType<typeof serve>) => void };",
    ],
    "docs/short-text.md": [
      "demo/board",
      `import { writeFileSync } from "node:fs";
       declare const text: string;`,
    ],
    "docs/board.md": [
      "demo/board",
      "declare const [element, text]: readonly [HTMLElement, string];",
    ],
    "docs/server.md": [
      "demo/together",
      `import type { Start } from "@fitzzero/quickdraw-ui/board";
       declare const line: {
         on: <T>(what: string, heard: (item: T) => void) => () => void;
         ask: (what: string, item: unknown) => Promise<Answer>;
         tell: (what: string, item: unknown) => void;
       };
       declare const kept: Start | undefined;
       declare const everybody: readonly { tell: (what: string, item: unknown) => void }[];
       interface Stored {
         read: () => Promise<Start | undefined>;
         write: (board: Start) => Promise<void>;
       }
       declare const database: {
         transaction: (run: (board: Stored) => Promise<void>) => Promise<void>;
       };
       declare const room: Room;
       declare const onStroke: (sent: Sent, who: Who) => Answer;`,
    ],
    "docs/accessibility.md": [
      "demo/dinner",
      `import { larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
       import { play } from "@fitzzero/quickdraw-ui/web";
       import type { Filled } from "@fitzzero/quickdraw-ui/draw";
       declare const [element, dinner, skin]: readonly [HTMLElement, Filled, Skin];`,
    ],
    "docs/forms.md": [
      "demo/dinner",
      `import {
         button,
         choice,
         column,
         drawing,
         each,
         field,
         fill,
         type Fill,
         picture,
         row,
         screen,
         slider,
         table,
         text,
         tick,
         title,
         toggle,
       } from "@fitzzero/quickdraw-ui/draw";
       import type { Screen } from "@fitzzero/quickdraw-ui/engine";
       import { type EditsIn, editsOf } from "@fitzzero/quickdraw-core/client/core";
       import { type Thing, thingContract } from "@project/shared";
       import { live } from "./app";
       import Drawing from "./drawing";
       import { whyOf } from "./why";
       const SIZES = [
         { id: "s", says: "Small" },
         { id: "m", says: "Medium" },
         { id: "l", says: "Large" },
       ] as const;
       declare const go: (to: string) => void;
       declare const newId: () => string;`,
    ],
  };
  /** Small typed stand-in for `quickdraw-core`'s `editsOf` seam so `docs/forms.md` compiles without depending on it. */
  const FORMS_BESIDE: Readonly<Record<string, string>> = {
    "node_modules/@fitzzero/quickdraw-core/client/core.ts": `
      import type { Choice, Field, Option, Press, Slider, Toggle } from "@fitzzero/quickdraw-ui/draw";
      export interface Contract<Row> { readonly __row?: Row }
      type KeysOf<Row, Kind> = { [K in keyof Row]: Row[K] extends Kind ? K : never }[keyof Row] & string;
      export type SavingState = "saving" | "saved" | "waiting" | null;
      export interface RowEdits<Row> {
        readonly text: (key: KeysOf<Row, string | null>, empty?: null) => Field;
        readonly long: (key: KeysOf<Row, string | null>, empty?: null) => Field;
        readonly number: (key: KeysOf<Row, number | null>, empty?: null) => Field;
        readonly toggle: (key: KeysOf<Row, boolean>) => Toggle;
        readonly choice: {
          <K extends keyof Row>(key: K, options: readonly (Option & ({ readonly id: Row[K] } | Row[K]))[]): Choice;
          (key: KeysOf<Row, number | null>): Slider;
        };
        readonly save: Press;
        readonly back: Press;
        readonly is: SavingState;
        readonly wrong: string | undefined;
      }
      export interface Edits<Row> {
        readonly is: SavingState;
        readonly of: (row: Partial<Row> | undefined) => RowEdits<Row>;
      }
      export interface EditsStore<Row> {
        readonly current: () => Edits<Row>;
        readonly subscribe: (onChange: (edits: Edits<Row>) => void) => () => void;
      }
      export type EditsIn<Store> = Store extends EditsStore<infer Row> ? Edits<Row> : never;
      export declare function editsOf<Row>(
        live: unknown,
        options: {
          readonly contract: Contract<Row>;
          readonly method: string;
          readonly saves?: "each" | "new" | "together";
          readonly why: (error: unknown) => string;
          readonly onSaved?: (row: Row) => void;
        },
      ): EditsStore<Row>;
      export declare function holdEntity<Row>(
        live: unknown,
        options: { readonly contract: Contract<Row>; readonly id: string },
        onData: (event: { readonly data: Row | undefined }) => void,
      ): { readonly release: () => void };
    `,
    "node_modules/@project/shared.ts": `
      import type { Contract } from "@fitzzero/quickdraw-core/client/core";
      export type Size = "s" | "m" | "l";
      export interface User {
        readonly id: string;
        readonly name: string;
        readonly size: Size;
        readonly hasSounds: boolean;
      }
      export interface Thing {
        readonly id: string;
        readonly name: string;
        readonly seats: number;
        readonly isPacked: boolean;
        readonly size: Size;
      }
      export declare const userContract: Contract<User>;
      export declare const thingContract: Contract<Thing>;
    `,
    "demo/dinner/app.ts": `export declare const live: unknown;`,
    "demo/dinner/why.ts": `export declare const whyOf: (error: unknown) => string;`,
    "demo/dinner/drawing.ts": `
      import { button, choice, column, drawing, field, row, screen, text, tick, toggle } from "@fitzzero/quickdraw-ui/draw";
      export default drawing({
        Profile: screen({
          Name: field("Name"),
          Size: choice("Size"),
          Sounds: toggle("Sounds"),
          "How it stands": column.states({
            saving: { Saving: text("Saving…") },
            saved: { Saved: text("Saved") },
            waiting: { Waiting: text("Waiting…") },
          }),
        }),
        "New thing": screen({
          What: field("What"),
          Seats: field("Seats").takes("number"),
          Failed: column({ "Why not": text.onlyIn("failed") }),
          Save: button("Save"),
          Cancel: button("Cancel"),
        }),
        Things: screen({
          Thing: row.many({
            Packed: tick,
            What: field("What"),
            Size: choice("Size"),
          }),
        }),
      });
    `,
  };
  const IMPORT = /^import [^;]+;\n/gm;
  /** Each example says itself what it imports. In one file, every name can only come once. */
  function importsIn(parts: readonly string[]): string {
    const all = parts.flatMap((one) => one.match(IMPORT) ?? []);
    const one = all.flatMap((line) => {
      const [, type = "", names = "", from = ""] =
        /^import (type )?{(.+)} (from .+)/.exec(line) ?? [];
      const each = names.split(",").map((name) => name.trim());
      return from === "" ? line : each.map((name) => `import { ${type}${name} } ${from}\n`);
    });
    return [...new Set(one)].join("");
  }
  const compile = (
    folder: string,
    code: string,
    drawing?: string,
    extra: Readonly<Record<string, string>> = {},
  ): readonly string[] =>
    new Compiler(`${folder}/only-in-this-test.ts`, "tsconfig.json", {
      ...extra,
      ...(drawing === undefined ? {} : { [`${folder}/drawing.ts`]: drawing }),
    })
      .check(code)
      .map(({ line, says }) => `${code.split("\n")[line - 1]?.trim()}: ${says}`);

  // The compiler already reads the parts to take where they stand, in demo/parts, and parts.test.ts there says that this page has
  // them to the letter.
  const OTHERS = DOCS.filter((path) => path !== "docs/parts.md");
  it.each([...OTHERS, "README.md"])("compiles: %s", (path) => {
    const [folder, known] = KNOWN[path] ?? ["demo/dinner", ""];
    const extra = path === "docs/forms.md" ? FORMS_BESIDE : {};
    // Whatever takes something for granted is no whole app.
    const [code, app] = [codeOn(read(path)), KNOWN[path] ? undefined : appOn(read(path))];
    if (app) {
      expect(compile(folder, app.drawing, undefined, extra)).toEqual([]);
      expect(compile(folder, app.main, app.drawing, extra)).toEqual([]);
      return;
    }
    const whole = code.filter(
      (one) => /^export /m.test(one) && (/^import /m.test(one) || !KNOWN[path]),
    );
    const parts = code.filter((one) => !whole.includes(one));
    // The parts of a page go into one file, each with a scope of its own.
    const scopes = parts.map(
      (one) => `{\n${one.replaceAll(IMPORT, "").replaceAll(/^export /gm, "")}}\n`,
    );
    const together = parts.length > 0 ? [[importsIn(parts), known, ...scopes].join("\n")] : [];
    expect(
      [...whole, ...together].flatMap((one) => compile(folder, one, undefined, extra)),
    ).toEqual([]);
  });

  it("compiles an 8-input form written solely from docs/forms.md and rejects wrong field types or missing saving states", () => {
    const eightInputs = `
      import {
        button,
        choice,
        column,
        drawing,
        field,
        fill,
        row,
        screen,
        slider,
        text,
        tick,
        toggle,
      } from "@fitzzero/quickdraw-ui/draw";
      import { type Contract, editsOf } from "@fitzzero/quickdraw-core/client/core";

      interface Booking {
        readonly id: string;
        readonly email: string;
        readonly note: string;
        readonly seats: number;
        readonly size: "s" | "m" | "l";
        readonly arrival: string;
        readonly loud: number;
        readonly alerts: boolean;
        readonly agreed: boolean;
      }
      declare const bookingContract: Contract<Booking>;
      declare const live: unknown;
      declare const whyOf: (error: unknown) => string;
      const SIZES = [
        { id: "s", says: "Small" },
        { id: "m", says: "Medium" },
        { id: "l", says: "Large" },
      ] as const;

      const Form = drawing({
        Book: screen.scrolls({
          "Email label": text("E-mail").for("Email"),
          Email: field("you@example.com").takes("email"),
          "Email mistake": text("Bad email").for("Email").onlyIn("wrong"),
          "Note label": text("Notes").for("Note"),
          Note: field("A few lines").linesUpTo(4),
          "Seats label": text("Seats").for("Seats"),
          Seats: field("2").takes("number"),
          "Size label": text("Size").for("Size"),
          Size: choice("Choose a size"),
          "Arrival label": text("Arrival day").for("Arrival"),
          Arrival: field("Choose a day").takes("date"),
          "Loud label": text("Loudness").for("Loud"),
          Loud: slider,
          "Alerts row": row({ "Alerts label": text("Alerts").for("Alerts").rest, Alerts: toggle }),
          Agreed: tick("I agree"),
          Status: column.states({
            saving: { Saving: text("Saving…") },
            saved: { Saved: text("Saved") },
            waiting: { Waiting: text("Waiting…") },
          }),
          Save: button("Save"),
        }),
      });

      const edits = editsOf(live, { contract: bookingContract, method: "update", why: whyOf });
      export const show = (rowData: Booking) => {
        const its = edits.current().of(rowData);
        return fill(Form, "Book", {
          Email: its.text("email"),
          Note: its.long("note"),
          Seats: its.number("seats"),
          Size: its.choice("size", SIZES),
          Arrival: its.text("arrival"),
          Loud: its.choice("loud"),
          Alerts: its.toggle("alerts"),
          Agreed: its.toggle("agreed"),
          Status: edits.current().is,
          Save: its.save,
        });
      };
    `;
    expect(compile("demo/dinner", eightInputs, undefined, FORMS_BESIDE)).toEqual([]);

    // Negative check 1: passing a boolean field to `its.text(...)` is rejected.
    const wrongField = eightInputs.replace('its.text("email")', 'its.text("agreed")');
    expect(compile("demo/dinner", wrongField, undefined, FORMS_BESIDE).length).toBeGreaterThan(0);

    // Negative check 2: omitting the `"waiting"` state from the status box is rejected.
    const missingWaiting = eightInputs.replace('waiting: { Waiting: text("Waiting…") },', "");
    expect(compile("demo/dinner", missingWaiting, undefined, FORMS_BESIDE).length).toBeGreaterThan(
      0,
    );
  });

  it("documents every drawing word used in drawings/every-input.ts inside docs/forms.md", () => {
    const formsDoc = read("docs/forms.md");
    const source = read("drawings/every-input.ts");
    const [, imported = ""] =
      /import \{([\s\S]*?)\} from "@fitzzero\/quickdraw-ui\/draw"/.exec(source) ?? [];
    const builders = imported
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== "" && name !== "drawing");
    const chained = [...source.matchAll(/\.([a-z][A-Za-z]*)\b/g)].map(([, word = ""]) => word);
    const taken = [...source.matchAll(/\.takes\("([^"]+)"\)/g)].map(([, kind = ""]) => kind);
    const words = [...new Set([...builders, ...chained, ...taken])];
    expect(words.length).toBeGreaterThan(20);
    const missing = words.filter((word) => !new RegExp(`\\b${word}\\b`).test(formsDoc));
    expect(missing).toEqual([]);
    // Also verify EveryInput serializes cleanly to short text with no invalid lines.
    expect(writeText(EveryInput)).toContain("Every input: screen");
  });
});

describe("pictures", () => {
  /** How long an animated WebP takes, in milliseconds. Each of its pictures says how long one sees it. */
  function durationOf(file: Buffer): number {
    let [at, sum] = [12, 0];
    while (at + 8 <= file.length) {
      const size = file.readUInt32LE(at + 4);
      if (file.toString("latin1", at, at + 4) === "ANMF") {
        sum += file.readUIntLE(at + 8 + 12, 3);
      }
      at += 8 + size + (size % 2);
    }
    return sum;
  }
  it("a film takes ten seconds and 3 MB at the most", () => {
    const film = readFileSync("docs/pictures/film.webp");
    expect(durationOf(film)).toBeGreaterThan(5_000);
    expect(durationOf(film)).toBeLessThanOrEqual(10_000);
    expect(film.length).toBeLessThanOrEqual(3 * 1024 * 1024);
  });
  it("all are on a page", () => {
    const pages = [README, ...DOCS.map(read)].join("\n");
    const unused = readdirSync("docs/pictures").filter(
      (name) => !pages.includes(`pictures/${name}`),
    );
    expect(unused).toEqual([]);
  });
});

describe("an app outside of this repository", () => {
  const home = mkdtempSync(join(tmpdir(), "an-app-"));
  // The small app, and what docs/lab.md has for it: its lab, and all its looks as text.
  const LAB = blocksIn(read("docs/lab.md")).filter(([language]) => language === "ts");
  /** The parts to take, as docs/parts.md has them. */
  const PARTS = globSync("demo/parts/{server.ts,*/{app,drawing}.ts}");
  const files = [
    ...["main.ts", ...LAB.map((_, at) => `lab-${at}.ts`)].map((name) => join(home, name)),
    ...PARTS.map((path) => join(home, path)),
  ];
  beforeAll(() => {
    const inside = join(home, "node_modules/@fitzzero/quickdraw-ui");
    PACKED.forEach((path) => cpSync(path, join(inside, path)));
    ["drawing.ts", "main.ts"].forEach((name) => cpSync(`demo/dinner/${name}`, join(home, name)));
    LAB.forEach(([, code], at) => writeFileSync(join(home, `lab-${at}.ts`), code));
    PARTS.forEach((path) => cpSync(path, join(home, path)));
  });
  afterAll(() => rmSync(home, { recursive: true }));

  it("bundles the small app, its lab and all parts to take without any settings", async () => {
    const { warnings, outputFiles } = await build({
      ...{ entryPoints: files, bundle: true, write: false, outdir: home },
    });
    expect(warnings).toEqual([]);
    expect(PARTS.length).toBeGreaterThan(3);
    expect(outputFiles).toHaveLength(3 + PARTS.length);
  });
  it("compiles them with TypeScript 5.9 and the settings in the README", () => {
    const [, says = ""] = /5\.9 also wants (.+?)\. If you set/.exec(README) ?? [];
    const own = JSON.parse(`{ ${says.replaceAll("`", "").replace(" and ", ", ")} }`) as object;
    const { options, errors } = ts.convertCompilerOptionsFromJson({ ...own, strict: true }, home);
    const program = ts.createProgram(files, { ...options, noEmit: true, types: [] });
    const said = ts.getPreEmitDiagnostics(program).map(({ messageText }) => messageText);
    expect(Object.keys(own)).toEqual(["module", "moduleResolution", "target"]);
    expect([...errors, ...said]).toEqual([]);
  });
  it("has a name for whatever it gets, so it can make .d.ts files", () => {
    const file = join(home, "gets.ts");
    writeFileSync(
      file,
      `import { change, find, inputsOf, readText } from "@fitzzero/quickdraw-ui/bones";
       import { alone, forAgent, type Hand, type Lies, Room, type Sent, stepsOf, TalkRoom, tellBoard, WALK_PAGE, type Who, type Wire, writeSteps } from "@fitzzero/quickdraw-ui/board";
       import { each, fill, link, words } from "@fitzzero/quickdraw-ui/draw";
       import { open, type Screen } from "@fitzzero/quickdraw-ui/engine";
       import { marked } from "@fitzzero/quickdraw-ui/marks";
       import { statesAsText } from "@fitzzero/quickdraw-ui/lab";
       import { asLook } from "@fitzzero/quickdraw-ui/flesh";
       import { bones, INKS, inked } from "@fitzzero/quickdraw-ui/skin";
       import { write } from "@fitzzero/quickdraw-ui/twin";
       import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
       import { type Board, openBoard } from "@fitzzero/quickdraw-ui/web/board";
       import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
       import { type Tried, tryPage } from "@fitzzero/quickdraw-ui/web/try";
       import { serve } from "@fitzzero/quickdraw-ui/node";
       import Drawing from "./drawing";
       export const [wire, room, read] = [alone(), new Room(undefined, Date.now), readText("")];
       export const talks = new TalkRoom(room, Date.now);
       export const took = (sent: Sent, who: Who) => [room.take(sent, who), room.since(0), room.undo("")];
       export const lines = (hand: Hand) => [hand.lines, hand.at, hand.draft];
       export const told = (lies: Lies) => [tellBoard(lies, "", () => ""), forAgent(lies), WALK_PAGE, writeSteps(lies.tree, stepsOf([]))];
       export const sent = (of: Wire, one: Sent) => of.send(one);
       export const drawn = [change(read.tree, ""), find(read.tree, ""), inputsOf(read.tree, ""), read.wrong];
       export const page = fill(Drawing, "Dinner", { Dish: each([], () => ({ Name: "", Votes: "", "Me too": null })), Idea: { value: "", onType: null } });
       export const [written, text] = [write(page, bones), statesAsText({ Drawing }, "Dinner")];
       export const opened = <S extends object>(screen: Screen<S>) => open(screen, () => undefined);
       export const look = [asLook(bones), INKS, inked];
       export const undo = link("Undo", () => undefined);
       export const says = [marked("**Gone.**"), words("Gone. ", undo)];
       export const shown = (one: Playing, board: Board, tried: Tried) => [one.place(), board.where(""), tried.at()];
       export const shows = [play, openBoard, tryPage];
       export const pagesIn = (folder: string) => serve(folder);
       const show = () => page;
       export const [dish, nowhere]: [Page<{ me?: string }, "/dish/[id]">, Page<{ me?: string }>] = [{ tab: "", show }, { tab: "", show }];
       export const app = pages({ "/dish/[id]": dish }, { nowhere, skin: bones });
       export const goes = (now: Now) => [app.to("/dish/[id]", { id: now.here.wide }), app.play(document.body)];
       export { Drawing };`,
    );
    const { options } = ts.convertCompilerOptionsFromJson({ module: "esnext" }, home);
    const how = { moduleResolution: ts.ModuleResolutionKind.Bundler, declaration: true };
    const program = ts.createProgram([file], {
      ...{ ...options, ...how, target: ts.ScriptTarget.ES2022 },
      ...{ strict: true, types: ["node"], typeRoots: [resolve("node_modules/@types")] },
      outDir: join(home, "out"),
    });
    const said = ts.getPreEmitDiagnostics(program).map(({ messageText }) => messageText);
    expect(said).toEqual([]);
  });
  it("gets the same files from bun and pnpm, which take the whole archive that GitHub makes", () => {
    const git = (input: string, ...asked: readonly string[]): readonly string[] =>
      execFileSync("git", asked, { encoding: "utf8", input }).split("\0").filter(Boolean);
    const known = git("", "ls-files", "-z", "-co", "--exclude-standard").filter((path) =>
      existsSync(path),
    );
    /** The file and all folders around it. When one of these stays away, so does the file. */
    const wayTo = (path: string): readonly string[] =>
      path.split("/").map((_, k, all) => all.slice(0, k + 1).join("/"));
    const paths = [...new Set(known.flatMap(wayTo))].join("\0");
    const said = git(paths, "check-attr", "-z", "--stdin", "export-ignore");
    // Each answer is three words: the path, the attribute, and its value.
    const away = new Set(said.filter((_, k) => k % 3 === 0 && said[k + 2] === "set"));
    const kept = known.filter((path) => !wayTo(path).some((one) => away.has(one)));
    expect([...kept].sort()).toEqual([...PACKED].sort());
  });
  it("takes the package from GitHub as it is", () => {
    // With one of these, npm fetches all of our tools before it hands over a package from git, npm 10 even fails, and
    // pnpm refuses it. bun runs `postprepare` in a checkout of this repository, and nobody else looks at that one.
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const built = ["preinstall", "install", "postinstall", "build", "prepack", "prepare"];
    expect(built.filter((name) => name in scripts)).toEqual([]);
  });
});
