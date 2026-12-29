// Whoever reads "Checkout → Paid is gone" in an answer writes the name like that in the next line, and there the arrow would mean
// an arrow. So a line gets the quotes that are missing in such a name, as long as it doesn't mean anything else.
import { around, arrowName, fits, nameIn, seek } from "#bones/address";
import { arrowLine, unlisted, verbIn } from "#bones/line-verbs";
import { hasSign, saidAs, wrongName } from "#bones/names";
import { readArrow } from "#bones/text";
import { type Arrow, entries, type Tree } from "#bones/tree";
import { bare, head, readFact, split, straightQuotes } from "#bones/words";

/** One of these names as a piece of an address, or else something in quotes, which stays as it is. */
function piecesOf(names: readonly string[]): RegExp {
  const all = [...names]
    .sort((one, other) => other.length - one.length)
    .map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`));
  const quoted = String.raw`"(?:[^"\\]|\\.)*(?:"|\\?$)|“[^“”]*”|„[^„“”]*[“”]|‘[^‘’]*’`;
  return new RegExp(String.raw`(?<![^\s.])(${all.join("|")})(?![^\s.:,])|${quoted}`, "g");
}

interface Meant extends Arrow {
  /** This arrow shall go. */
  readonly isGone: boolean;
  /** The line can only be about an arrow: it has no verb, or one such as `connect`. */
  readonly isOnly: boolean;
}
/** The arrow that a line is about as it stands. */
function arrowIn(said: string): Meant | undefined {
  const own = arrowLine(said);
  const [first = "", ...rest] = (own ?? said).split(" ");
  const verb = verbIn(first);
  const arrow = verb === "add" || verb === "remove" ? readArrow(rest.join(" ")) : undefined;
  return arrow && { ...arrow, isGone: verb === "remove", isOnly: own !== undefined };
}
/** An arrow by the last names of its ends, because each line can say them in another way. */
const drawnAs = ({ from, to }: Arrow): string => arrowName({ from: nameIn(from), to: nameIn(to) });
/** Whether a line that adds something says what that box is. Without a word about it, it goes into one that is there. */
function addsBox(tree: Tree, line: string): boolean {
  const [address, about] = head(line.replace(/^\S+ /, ""));
  const into = around(bare(address).replaceAll(" > ", "."));
  return about === ""
    ? typeof seek(tree, into) === "object"
    : split(about).some((part) => !part.startsWith('"') && readFact(part) !== undefined);
}
/**
 * Whether a line means an arrow as it stands, and not the box in `named`, where that has its quotes. Both ends are there then, or
 * these lines bring them, and so is an arrow that shall go. It's also one when an end is missing, as long as it doesn't add a box.
 * So whoever has meant an arrow reads what is wrong with it, and never gets a box in its place.
 */
function isArrow(tree: Tree, said: string, named: string, brought: ReadonlySet<string>): boolean {
  const arrow = arrowIn(said);
  if (!arrow) {
    return false;
  }
  // One end can fit several boxes. Whoever does the line says so.
  const [from = [], to = []] = [arrow.from, arrow.to].map((end) => {
    const one = seek(tree, end);
    return typeof one === "object" ? [one] : [...fits(tree, end)];
  });
  const isThere =
    (from.length > 0 || brought.has(arrow.from)) && (to.length > 0 || brought.has(arrow.to));
  if (arrow.isGone && !arrow.isOnly) {
    const isAt = (all: typeof from, end: string): boolean => all.some(({ path }) => path === end);
    const isDrawn = tree.arrows.some((one) => isAt(from, one.from) && isAt(to, one.to));
    return isThere && (isDrawn || brought.has(drawnAs(arrow)));
  }
  return isThere || (!arrowIn(named) && (arrow.isOnly || !addsBox(tree, named)));
}

/**
 * The same lines, with quotes around the signs in every name at their beginning. A name that a line gives is one as well. And
 * what somebody has said on the board, in just these quotes, isn't the box with that name.
 */
export function withKnownNames(tree: Tree, lines: string, notes: readonly string[] = []): string {
  if (!hasSign(lines)) {
    return lines;
  }
  const rows = lines.split("\n").map((line) => {
    const said = unlisted(line.trim());
    return { line, said, ends: head(said) };
  });
  const given = rows.flatMap(({ ends: [begins, about] }) =>
    begins.startsWith("rename ") ? [bare(straightQuotes(about))] : [],
  );
  const sentences = new Set(notes.map((says) => JSON.stringify(says)));
  const isMeant = (name: string): boolean =>
    hasSign(name) && lines.includes(name) && !sentences.has(straightQuotes(name));
  const names = new Set([
    ...entries(tree).flatMap(({ box }) => (isMeant(box.name) ? [box.name] : [])),
    ...given.filter((name) => isMeant(name) && wrongName(name) === undefined),
  ]);
  if (names.size === 0) {
    return lines;
  }
  const pieces = piecesOf([...names]);
  const brought = new Set([
    ...given,
    ...rows.map(({ ends: [begins] }) => bare(begins.replace(/^(?:add|create) /, ""))),
    ...rows.flatMap(({ said }) => {
      const arrow = arrowIn(said);
      return arrow && !arrow.isGone ? [drawnAs(arrow)] : [];
    }),
  ]);
  return rows
    .map(({ line, said, ends: [begins] }) => {
      const own = begins.replaceAll(pieces, (all, name?: string) =>
        name === undefined ? all : saidAs(name),
      );
      const withQuotes = (text: string): string => text.replace(begins, () => own);
      const isName = own !== begins && !isArrow(tree, said, withQuotes(said), brought);
      return isName ? withQuotes(line) : line;
    })
    .join("\n");
}
