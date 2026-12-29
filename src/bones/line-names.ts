// Whoever reads "Checkout → Paid is gone" in an answer writes the name like that in the next line, and there the arrow would mean
// an arrow. So a line gets the quotes that are missing in such a name, as long as it doesn't mean anything else.
import { seek } from "#bones/address";
import { arrowLine, unlisted, verbIn } from "#bones/line-verbs";
import { hasSign, saidAs, wrongName } from "#bones/names";
import { readArrow } from "#bones/text";
import { entries, type Tree } from "#bones/tree";
import { bare, head, straightQuotes } from "#bones/words";

/** One of these names as a piece of an address, or else something in quotes, which stays as it is. */
function piecesOf(names: readonly string[]): RegExp {
  const all = [...names]
    .sort((one, other) => other.length - one.length)
    .map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`));
  const quoted = String.raw`"(?:[^"\\]|\\.)*(?:"|\\?$)|“[^“”]*”|„[^„“”]*[“”]|‘[^‘’]*’`;
  return new RegExp(String.raw`(?<![^\s.])(${all.join("|")})(?![^\s.:,])|${quoted}`, "g");
}

/** Whether a line means an arrow as it stands. Both of its ends are there then, and so is the arrow that shall go. */
function isArrow(tree: Tree, said: string): boolean {
  const own = arrowLine(said);
  const [first = "", ...rest] = (own ?? said).split(" ");
  const verb = verbIn(first);
  const arrow = verb === "add" || verb === "remove" ? readArrow(rest.join(" ")) : undefined;
  const [from, to] = arrow ? [seek(tree, arrow.from), seek(tree, arrow.to)] : [];
  return (
    typeof from === "object" &&
    typeof to === "object" &&
    (own !== undefined ||
      verb === "add" ||
      tree.arrows.some((one) => one.from === from.path && one.to === to.path))
  );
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
  return rows
    .map(({ line, said, ends: [begins] }) => {
      const own = begins.replaceAll(pieces, (all, name?: string) =>
        name === undefined ? all : saidAs(name),
      );
      return own === begins || isArrow(tree, said) ? line : line.replace(begins, () => own);
    })
    .join("\n");
}
