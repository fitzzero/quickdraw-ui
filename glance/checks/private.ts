// The repository is public, so no private name may get into this folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { rightAnswer, textFor } from "../answers";
import { callsOf, drawingsOf, makePapers } from "../calls";
import { promptOf } from "../prompts";
import type { Found } from "./shared";

const HOME = join(import.meta.dirname, "..");
const LIST = join(HOME, "private-names.txt");

/** What a program may have left in a saved answer: a path, an id, an e-mail address. */
const TRACES: readonly (readonly [what: string, pattern: RegExp])[] = [
  ["a path of somebody's machine", /\/(?:home|Users|tmp|var|private)\/[\w-]/],
  ["an id", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i],
  ["an e-mail address", /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
];

/** The names for no file at all, and those that only drawings and prompts can't have. */
function names(): { everywhere: string[]; asked: string[] } {
  if (!existsSync(LIST)) {
    throw new Error(
      "glance/private-names.txt is missing. Git ignores it, because the names in it are private. " +
        "Write one name a line under [everywhere], and under [asked] what only drawings and " +
        "prompts can't have.",
    );
  }
  const [everywhere = "", asked = ""] = readFileSync(LIST, "utf8").split(/^\[asked\]$/m);
  const lines = (text: string): string[] =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !/^[#[]/.test(line));
  return { everywhere: lines(everywhere), asked: lines(asked) };
}

/** The names that a text holds. A name counts wherever a word starts with it. */
function namesIn(text: string, list: readonly string[]): string[] {
  const plain = text.toLowerCase();
  return list.filter((name) => {
    const own = name.toLowerCase();
    for (let at = plain.indexOf(own); at >= 0; at = plain.indexOf(own, at + 1)) {
      if (at === 0 || !/[a-z0-9]/.test(plain[at - 1] ?? "") || !/[a-z0-9]/.test(own[0] ?? "")) {
        return true;
      }
    }
    return false;
  });
}

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (path === LIST || entry.name === ".local") {
      return [];
    }
    return entry.isDirectory() ? files(path) : [path];
  });
}

export function privateNames(): Found {
  const { everywhere, asked } = names();
  const all = files(HOME);
  const wrong = all.flatMap((path) => {
    const text = readFileSync(path, "utf8");
    const name = relative(HOME, path);
    const list = name.startsWith("drawings") ? [...everywhere, ...asked] : everywhere;
    const own = name === "checks/private.ts" ? [] : TRACES;
    return [
      ...namesIn(`${name}\n${text}`, list).map((one) => `${name} holds "${one}"`),
      ...own.filter(([, pattern]) => pattern.test(text)).map(([what]) => `${name} holds ${what}`),
    ];
  });
  return {
    said: `${all.length} files without one of ${everywhere.length + asked.length} private names`,
    wrong: everywhere.length > 0 && asked.length > 0 ? wrong : ["the list of names is empty"],
  };
}

/** Every prompt of both rounds. A program would load a file for an @. */
export function prompts(): Found {
  const { everywhere, asked } = names();
  let count = 0;
  const wrong = (["1", "2"] as const).flatMap((round) => {
    const [papers, drawings] = [makePapers(round), drawingsOf(round)];
    return callsOf(round, papers, { size: "large", sees: true }).flatMap((call) => {
      const [drawing, paper] = [drawings.get(call.drawing), papers.get(call.drawing)];
      if (!drawing || !paper) {
        return [];
      }
      count += 1;
      const row = (step: number): string => rightAnswer({ ...call, step }, drawing, paper);
      const text = promptOf(call, paper, textFor(call, drawing, row) ?? "");
      const found = namesIn(text, [...everywhere, ...asked, "@"]);
      return found.map((one) => `a prompt about ${call.drawing} holds "${one}"`);
    });
  });
  return { said: `${count} prompts without a private name or an @`, wrong: [...new Set(wrong)] };
}
