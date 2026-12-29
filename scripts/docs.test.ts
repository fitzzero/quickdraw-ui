// What README.md and the pages in docs/ tell somebody who knows nothing else. So all of it has to be true: every link leads
// somewhere, the compiler takes all code, and the small app is the one in demo/dinner that a browser test opens.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Compiler } from "./compiler";

// The compiler reads some hundred files here, and npm copies as many.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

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
  .filter((path) => !path.startsWith(".") && existsSync(path));

/** What stands between two fences, with the word behind the first one. */
const blocksIn = (page: string): readonly (readonly [language: string, code: string])[] =>
  [...page.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map(([, language = "", code = ""]) => [
    language,
    code,
  ]);
const withoutCode = (page: string): string =>
  page.replaceAll(/^```[\s\S]*?^```$/gm, "").replaceAll(/`[^`\n]*`/g, "");

describe("links", () => {
  /** As GitHub makes the address of a heading. */
  const slugOf = (heading: string): string =>
    heading
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
      .trim()
      .replaceAll(/\s/g, "-");
  const headingsIn = (path: string): readonly string[] =>
    [...withoutCode(read(path)).matchAll(/^#+ (.+)$/gm)].map(([, says = ""]) => slugOf(says));
  const linksIn = (page: string): readonly string[] => [
    ...[...withoutCode(page).matchAll(/\]\(([^)\s]+)\)/g)].map(([, to = ""]) => to),
    ...[...page.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map(([, to = ""]) => to),
  ];

  it.each(PAGES)("in %s all lead somewhere", (path) => {
    const lost = linksIn(read(path)).filter((to) => {
      const [file = "", heading] = to.split("#");
      const isElsewhere = /^\w+:/.test(to) || ["main.js", "lab.js"].includes(to);
      const target = file === "" ? path : join(dirname(path), file);
      const isThere =
        existsSync(target) && (heading === undefined || headingsIn(target).includes(heading));
      return !isElsewhere && !isThere;
    });
    expect(lost).toEqual([]);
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
    const missing = DOCS.filter((path) => {
      const isIn = (page: string): boolean => page.includes(`(${path.replace("docs/", "")}`);
      return !README.includes(`(${path}`) && !DOCS.some((other) => isIn(read(other)));
    });
    expect(missing).toEqual([]);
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
    expect(start).toContain("npx vite");
    expect(lines.length).toBeLessThanOrEqual(60);
  });
  it("is about as large as docs/speed.md says", async () => {
    const { outputFiles } = await build({
      ...{ entryPoints: ["demo/dinner/main.ts"], bundle: true, minify: true, write: false },
      ...{ format: "esm", target: "es2022" },
    });
    const size = gzipSync(outputFiles[0]?.contents ?? "", { level: 9 }).byteLength / 1024;
    const [, says] = /is about (\d+) KB, compressed/.exec(read("docs/speed.md")) ?? [];
    // With less room, two changes that are both fine alone would be too much together.
    expect(Math.abs(size - Number(says)), `it's ${size.toFixed(1)} KB`).toBeLessThan(10);
  });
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
      `import { button, drawing, fill, type Filled, screen, text } from "@fitzzero/quickdraw-ui/draw";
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
           Thing: button.many.placed,
           Plot: text.many.placed,
         }),
       });`,
    ],
    "docs/board.md": [
      "demo/board",
      "declare const [element, text]: readonly [HTMLElement, string];",
    ],
    "docs/server.md": [
      "demo/together",
      `import type { Sent, Start, Stroke, Who } from "@fitzzero/quickdraw-ui/board";
       type Answer = { n?: number; isTaken?: true; wrong: readonly string[] };
       declare const line: {
         on: <T>(what: string, heard: (item: T) => void) => () => void;
         ask: (what: string, item: unknown) => Promise<Answer>;
         tell: (what: string, item: unknown) => void;
       };
       declare const kept: Start | undefined;
       declare const everybody: readonly { tell: (what: string, stroke: Stroke) => void }[];`,
    ],
  };
  const IMPORT = /^import [^;]+;\n/gm;
  const compile = (folder: string, code: string): readonly string[] =>
    new Compiler(`${folder}/only-in-this-test.ts`, "tsconfig.json")
      .check(code)
      .map(({ line, says }) => `${code.split("\n")[line - 1]?.trim()}: ${says}`);

  it.each([...DOCS, "README.md"])("compiles: %s", (path) => {
    const [folder, known] = KNOWN[path] ?? ["demo/dinner", ""];
    const code = blocksIn(read(path)).flatMap(([language, one]) => (language === "ts" ? one : []));
    const whole = code.filter((one) => one.includes("export default"));
    const parts = code.filter((one) => !whole.includes(one) && path !== "README.md");
    // The parts of a page go into one file. Each has a scope of its own, and nobody imports the same twice.
    const imports = new Set(parts.flatMap((one) => one.match(IMPORT) ?? []));
    const scopes = parts.map((one) => `{\n${one.replaceAll(IMPORT, "")}}\n`);
    const together = parts.length > 0 ? [[...imports, known, ...scopes].join("\n")] : [];
    expect([...whole, ...together].flatMap((one) => compile(folder, one))).toEqual([]);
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
  const files = ["main.ts", ...LAB.map((_, at) => `lab-${at}.ts`)].map((name) => join(home, name));
  let packed: readonly string[] = [];
  beforeAll(() => {
    // Exactly the files that npm takes out of a repository on GitHub.
    const said = execFileSync("npm", ["pack", "--dry-run", "--json"], { encoding: "utf8" });
    // Up to npm 11 it's a list, and from then on an object with names.
    const [taken] = Object.values(
      JSON.parse(said) as Record<string, { files: readonly { path: string }[] }>,
    ).map((one) => one.files);
    const inside = join(home, "node_modules/@fitzzero/quickdraw-ui");
    packed = taken?.map(({ path }) => path) ?? [];
    packed.forEach((path) => cpSync(path, join(inside, path)));
    ["drawing.ts", "main.ts"].forEach((name) => cpSync(`demo/dinner/${name}`, join(home, name)));
    LAB.forEach(([, code], at) => writeFileSync(join(home, `lab-${at}.ts`), code));
  });
  afterAll(() => rmSync(home, { recursive: true }));

  it("bundles the small app and its lab without any settings", async () => {
    const { warnings, outputFiles } = await build({
      ...{ entryPoints: files, bundle: true, write: false, outdir: home },
    });
    expect(warnings).toEqual([]);
    expect(outputFiles).toHaveLength(3);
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
    expect([...kept].sort()).toEqual([...packed].sort());
  });
  it("takes the package from GitHub as it is", () => {
    // With one of these, npm fetches all of our tools before it hands over a package from git, npm 10 even fails, and
    // pnpm refuses it. bun runs `postprepare` in a checkout of this repository, and nobody else looks at that one.
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const built = ["preinstall", "install", "postinstall", "build", "prepack", "prepare"];
    expect(built.filter((name) => name in scripts)).toEqual([]);
  });
});
