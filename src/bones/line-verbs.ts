// Verb aliases, arrow shorthands, colon-free `move`, `swap`, and the place that a text for a field needn't say, for change lines
// written by people and agents.
import { act, Refused, type Step } from "#bones/act";
import { around, entryAt, join, seek, short } from "#bones/address";
import { listIn } from "#bones/edit";
import { ARROW } from "#bones/names";
import { readArrow } from "#bones/text";
import type { Entry, Tree } from "#bones/tree";
import { bare, head, split } from "#bones/words";

export { besideField } from "#bones/beside-field";

export const VERBS = ["add", "set", "move", "rename", "remove"] as const;
export type Verb = (typeof VERBS)[number];
/** No object, because one knows words such as "constructor" already. */
const OTHER_VERBS: ReadonlyMap<string, Verb> = new Map([
  ["create", "add"],
  ["change", "set"],
  ["delete", "remove"],
]);
export const canonicalVerb = (word: string): string => OTHER_VERBS.get(word) ?? word;
export const verbIn = (word: string): Verb | undefined =>
  VERBS.find((one) => one === canonicalVerb(word));
export const unlisted = (said: string): string =>
  said.replace(/^(?:[-*•]|\d+[.):]) +/, "").replace(/^`(.+)`$/, "$1");
export const IS_CHANGE = /^(?:add|create|set|change|move|rename|remove|delete|swap) /;
const IS_ANY_CHANGE = /^(?:add|create|set|change|move|rename|remove|delete|swap)\s/i;
const ARROW_VERB = /^(?:(add|create|remove|delete)\s+arrow|(arrow|connect|disconnect)):?\s+(.+)$/i;
const mask = (s: string): string => s.replaceAll(/"(?:[^"\\]|\\.)*"/g, (q) => "x".repeat(q.length));

/** With the one sign for an arrow that no name can have in it. So whoever reads this line later can't take it for a name. */
function withPlainArrow(said: string): string {
  const { 0: sign = "", index = 0 } = ARROW.exec(mask(said)) ?? {};
  return `${said.slice(0, index)}->${said.slice(index + sign.length)}`;
}
export function arrowLine(
  raw: string,
  isKnown = (_: string): boolean => false,
): string | undefined {
  const said = unlisted(raw);
  const [, word, , rest] = ARROW_VERB.exec(said) ?? [];
  if (rest !== undefined && readArrow(rest)) {
    const tail = said.replace(/^(?:add|create|remove|delete)\s+/i, "");
    const at = ARROW.exec(mask(tail))?.index ?? 0;
    if ((word !== undefined || !IS_ANY_CHANGE.test(said)) && !isKnown(tail.slice(0, at).trim())) {
      const verb = /^(?:remove|delete|disconnect)\b/i.test(said) ? "remove" : "add";
      return `${verb} ${withPlainArrow(rest)}`;
    }
  }
  return !IS_ANY_CHANGE.test(said) &&
    !/^(?:line\s+up|put|write)(?:[\s:]|$)/i.test(said) &&
    readArrow(said)
    ? `add ${said}`
    : undefined;
}
export const isOwnLine = (said: string): boolean =>
  IS_CHANGE.test(said) && !/^(?:add|create) [^.:,>]*(?:[:,]|$)/.test(said);

/** It looks for the place only where a word has ended. So a long gap in a line costs no more than its letters. */
const PLACE_TAIL =
  /^(.+?)(?<=\S)\s+((?:before|after) .+|(?:into|in|to) (?!front of\b).+|first|last|(?:(?:at|on) )?(?:the )?top level)$/;
export function splitMove(
  rest: string,
  isKnown: (name: string) => boolean,
): readonly [string, string] {
  const [address, about] = head(rest);
  const found =
    !mask(rest).includes(":") && address && !isKnown(address)
      ? PLACE_TAIL.exec(mask(address))
      : null;
  if (!found?.[1] || !found[2]) {
    return [address, about];
  }
  const place = address.slice(address.length - found[2].length).trim();
  return [address.slice(0, found[1].length).trim(), about ? `${place}, ${about}` : place];
}

export function splitSwap(rest: string): readonly [string, string] | undefined {
  const parts = split(rest.replace(/^:\s*/, ""));
  if (parts.length === 2 && parts[0] && parts[1]) {
    return [parts[0], parts[1]];
  }
  const body = parts.length === 1 ? (parts[0] ?? "") : "";
  const found = /^(.+?)(?<=\S)\s+(?:and|with|<->)\s+(.+)$/i.exec(mask(body));
  return found?.[1] && found[2]
    ? [body.slice(0, found[1].length).trim(), body.slice(body.length - found[2].length).trim()]
    : undefined;
}

function tryLook(tree: Tree, address: string): Entry | undefined {
  for (const one of [bare(address), bare(address).replaceAll(" > ", ".")]) {
    const found = seek(tree, one);
    if (typeof found === "object") {
      return found;
    }
  }
  return undefined;
}
function pairToSwap(
  tree: Tree,
  [left, right]: readonly [string, string],
  look: (tree: Tree, address: string) => Entry,
): readonly [Entry, Entry] {
  const [foundA, foundB] = [tryLook(tree, left), tryLook(tree, right)];
  const beside = (known: Entry | undefined, raw: string): Entry | undefined =>
    known && entryAt(tree, join(around(known.path), bare(raw)));
  const a = foundA ?? beside(foundB, left) ?? look(tree, left);
  return [a, foundB ?? beside(a, right) ?? look(tree, right)];
}

export function swapBoxes(
  tree: Tree,
  rest: string,
  look: (tree: Tree, address: string) => Entry,
): readonly Step[] {
  const pair = splitSwap(rest);
  if (!pair) {
    throw new Refused("this says too little. It should look like `swap First and Second`");
  }
  const [a, b] = pairToSwap(tree, pair, look);
  const home = around(a.path);
  if (home !== around(b.path)) {
    throw new Refused(
      `${short(tree, a.path)} and ${short(tree, b.path)} aren't in the same box. Use move to put them into each other's place`,
    );
  }
  const list = listIn(tree, home);
  const [i, j] = [a, b].map(({ box }) => list.findIndex((one) => one.name === box.name)) as [
    number,
    number,
  ];
  const [low, high, first, second] = i <= j ? [i, j, a.path, b.path] : [j, i, b.path, a.path];
  const step1 = act(tree, { do: "move", box: second, into: home, place: { before: first } });
  const step2 =
    step1 && high > low + 1
      ? act(step1.tree, {
          do: "move",
          box: first,
          into: home,
          place: { after: join(home, list[high - 1]?.name ?? "") },
        })
      : undefined;
  return [step1, step2].flatMap((one) => (one ? [one] : []));
}
