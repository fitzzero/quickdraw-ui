// The rules for whoever changes this package. CLAUDE.md has those that hold everywhere, and .claude/rules has a file for each part.
// Nobody runs them, so nobody would notice when one speaks of a file that is gone, or when nobody gets to read it any more.
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";

const [ALL, HOME] = ["CLAUDE.md", ".claude/rules"];
const PARTS = readdirSync(HOME).map((name) => `${HOME}/${name}`);
/** So many bytes everybody reads, whatever they work on, and so many whoever opens a file of one part. */
const [MOST, MOST_OF_A_PART] = [4 * 1024, 8 * 1024];

const read = (path: string): string => readFileSync(path, "utf8");
/**
 * For which files a part counts. Claude Code takes a file for one that everybody has to read when it doesn't understand these lines, and
 * says nothing about that. So they only have this one form.
 */
const HEAD = /^---\npaths:\n((?: {2}- "[^"\n]+"\n)+)---\n/;
const patternsOf = (part: string): readonly string[] =>
  [...(HEAD.exec(read(part))?.[1] ?? "").matchAll(/"(.+)"/g)].map(([, one = ""]) => one);
/** The files that a pattern means. git reads it as Claude Code does. */
const meantBy = (...patterns: readonly string[]): readonly string[] => {
  const each = patterns.flatMap((one) => ["-x", one]);
  const said = execFileSync("git", ["ls-files", "-z", "-ci", ...each], { encoding: "utf8" });
  return said.split("\0").filter(Boolean);
};

describe.each(PARTS)("%s", (part) => {
  it("says for which files it counts, and each line of that finds some", () => {
    const patterns = patternsOf(part);
    expect(patterns, "It begins with `paths:`, and each line has quotes").not.toEqual([]);
    expect(patterns.filter((one) => meantBy(one).length === 0)).toEqual([]);
  });
  it("is short, because whoever opens a single file there reads all of it", () => {
    expect(
      Buffer.byteLength(read(part)),
      "Which of these does a test refuse by now, and what stands beside the code already?",
    ).toBeLessThanOrEqual(MOST_OF_A_PART);
  });
});

describe(ALL, () => {
  /** Each row of the table: the files that are right in there, and which part has their rules. */
  const rows = [...read(ALL).matchAll(/^\| (`.+`) +\| \[.+\]\((.+)\) +\|$/gm)].map(
    ([, places = "", part = ""]) => {
      const all = [...places.matchAll(/`([^`]+)`/g)].flatMap(([, one = ""]) => [one, `${one}/*`]);
      return [part, globSync(all).filter((path) => statSync(path).isFile())] as const;
    },
  );

  it("is short, because every agent reads it, whatever it works on", () => {
    expect(
      Buffer.byteLength(read(ALL)),
      `What only counts for a part goes into its file in ${HOME}`,
    ).toBeLessThanOrEqual(MOST);
  });
  it("leads to the rules of each part", () => {
    expect(rows.map(([part]) => part).sort()).toEqual([...PARTS].sort());
  });
  it.each(rows)("says the same as %s about where that counts", (part, files) => {
    const meant = new Set(meantBy(...patternsOf(part)));
    expect(files).not.toEqual([]);
    expect(files.filter((path) => !meant.has(path))).toEqual([]);
  });
  it("leads on to every other part that counts for the same file", () => {
    // Whoever goes by the table only opens the rules that it names. Each browser test belongs to some part, and testing.md says so.
    const meant = new Map(PARTS.map((part) => [part, new Set(meantBy(...patternsOf(part)))]));
    const lost = rows
      .flatMap(([, files]) => files)
      .filter((path) => !path.startsWith("browser/"))
      .flatMap((path) => {
        const known = rows.filter(([, files]) => files.includes(path)).map(([part]) => part);
        const links = known.map(read).join("");
        const others = PARTS.filter((part) => !known.includes(part) && meant.get(part)?.has(path));
        return others
          .filter((part) => !links.includes(`](${basename(part)})`))
          .map(
            (part) => `${path} also belongs to ${part}, and none of ${known.join(", ")} says so`,
          );
      });
    expect([...new Set(lost)]).toEqual([]);
  });
  it("has a part for every file of src", () => {
    const known = new Set(meantBy(...PARTS.flatMap(patternsOf)));
    expect(
      meantBy("/src/**").filter((path) => !known.has(path)),
      `Which part is that? Its file in ${HOME} says so in its first lines, and so does the table in ${ALL}`,
    ).toEqual([]);
  });
});

describe("what the rules name", () => {
  const WORD = /[\w$]+/g;
  const { scripts, imports, exports } = JSON.parse(read("package.json")) as Record<
    "scripts" | "imports" | "exports",
    Readonly<Record<string, unknown>>
  >;
  /** Every word of our code, of its tests and of its settings. */
  const known = new Set(
    meantBy("*.ts", "*.js", "*.json", "*.html")
      .filter((path) => existsSync(path))
      .flatMap((path) => read(path).match(WORD) ?? []),
  );
  /** `src/web/{again,try}.ts` means both of them. */
  function eachOf(said: string): readonly string[] {
    const [, before = "", all, after = ""] = /^(.*)\{(.+)\}(.*)$/.exec(said) ?? [];
    return all === undefined ? [said] : all.split(",").map((one) => before + one + after);
  }
  /** Whether this repository has it. Nobody asks for what is no name, such as a piece of HTML. */
  function isThere(said: string): boolean {
    if (/^#[\w-]+$/.test(said)) {
      return said in imports;
    }
    if (/^#[\w/-]+$/.test(said)) {
      return existsSync(`${said.replace("#", "src/")}.ts`);
    }
    if (/^\/[\w/]+$/.test(said)) {
      return `.${said}` in exports;
    }
    if (/^[\w.]+(?:\/[\w.{},*-]+)+$|^[\w-]+\.(?:ts|js|json|md|txt)$/.test(said)) {
      return said.startsWith("../") || eachOf(said).every((path) => globSync(path).length > 0);
    }
    const [name] = /^[A-Za-z_$][\w$]*(?:\??\.[\w$]+)*/.exec(said) ?? [];
    const isName = name !== undefined && /^(?:\?\.|\(.*\))?$/.test(said.slice(name.length));
    return !isName || (name.match(WORD) ?? []).every((word) => known.has(word));
  }

  it.each([ALL, ...PARTS])("%s: every file, every command and every name is there", (file) => {
    const text = read(file).replace(HEAD, "");
    const commands = [...text.matchAll(/\bbun run ([\w:]+)/g)].map(([, name = ""]) => name);
    expect(commands.filter((name) => !(name in scripts))).toEqual([]);
    const said = [...text.replaceAll(/^```[\s\S]*?^```$/gm, "").matchAll(/`([^`\n]+)`/g)];
    const lost = said.map(([, one = ""]) => one).filter((one) => !isThere(one));
    expect(lost, "Nobody in here is called that any more. Is the rule still true?").toEqual([]);
  });
  it.each([ALL, ...PARTS])("%s: what stands in a file by its words does stand there", (file) => {
    const pairs = [...read(file).matchAll(/`([^`\n]+)` (?:in|of) `([\w./-]+\.\w+)`/g)];
    const lost = pairs.filter(([, name = "", path = ""]) => {
      const last =
        name
          .replace(/\(.*\)$/, "")
          .split(".")
          .at(-1) ?? "";
      return !read(path).includes(last);
    });
    expect(lost.map(([pair]) => pair)).toEqual([]);
  });
});
