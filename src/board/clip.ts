// A box goes out of a board as a text, for another board or for a chat. What comes back is in `paste.ts`.
import { away } from "#board/away";
import { freeName } from "#board/fit";
import { mapBox, now } from "#board/follow";
import { entriesIn, entryAt, isIn } from "#bones/address";
import { withFacts, withInside } from "#bones/anew";
import { change } from "#bones/change";
import { writeText, writeWith } from "#bones/text";
import { type Box, entriesOf, type Entry, type Tree } from "#bones/tree";

/** The text of a box and all that's in it. Whatever is `same as` something outside of it is spelled out. */
export function clipOf(tree: Tree, path: string): string {
  const box = entryAt(tree, path)?.box;
  return box ? writeText(alone(tree, path, box)) : "";
}

/**
 * The same as it stands on this board: whatever it repeats is still there, and so are the boxes that its arrows lead
 * to. Before the address of such a box stands a /, as before no name. With `isCut`, the arrows that lead to it come
 * along as well, because nobody else has them any more.
 */
export function clipHere(tree: Tree, path: string, isCut = false): string {
  const box = entryAt(tree, path)?.box;
  if (!box) {
    return "";
  }
  const at = (address: string): string =>
    isIn(address, path) ? box.name + address.slice(path.length) : `/${address}`;
  const arrows = tree.arrows
    .filter(({ from, to }) => isIn(from, path) || (isCut && isIn(to, path)))
    .map((arrow) => ({ ...arrow, from: at(arrow.from), to: at(arrow.to) }));
  return writeWith({ boxes: [mapBox(box, at)], arrows }, (address) => address);
}

/** A sentence as it stands on the board. Whatever its words are, it comes back as one. */
export const clipNote = (says: string): string => `write ${JSON.stringify(says)}`;

const pageOf = (path: string): string => path.split(".")[0] ?? path;

/**
 * A box on a board of its own. The pages that it repeats something of come along at first. Then they go again, and as
 * always when somebody deletes a page, whoever repeats a part of it gets that.
 */
function alone(tree: Tree, path: string, box: Box): Tree {
  const pages = pagesFor(tree, path);
  const name = freeName(box.name, pages);
  const moved = new Map([[path, name]]);
  const at = (address: string): string => now(address, moved);
  const comes = (address: string): boolean =>
    isIn(address, path) || pages.some((page) => isIn(address, page.name));
  // An arrow that begins or ends at the box means this one, and not the one that is still in its page.
  const arrows = tree.arrows
    .filter(({ from, to }) => comes(from) && comes(to))
    .map((arrow) => ({ ...arrow, from: at(arrow.from), to: at(arrow.to) }));
  // Nothing is around it here, so there is no state that it could be there for.
  // And what is outside of it can only be seen by the old addresses: a page can have a box with its own name.
  const own = withFacts({ ...mapBox(onItsOwn(box, path), at), name }, { onlyIn: undefined });
  const all: Tree = { boxes: [own, ...pages.map((page) => repeating(page, at))], arrows };
  const last = pages.reduce((so, page) => change(so, away(so, page.name).changes).tree, all);
  const { boxes, arrows: left } = change(last, [{ do: "rename", box: name, name: box.name }]).tree;
  // Whoever reads it sees that it lies on top of a page. Wherever somebody pastes it, there is one again.
  const over = box.over !== undefined && !isIn(box.over, path) ? pageOf(box.over) : undefined;
  return {
    boxes: boxes.map((one) => (over === undefined ? one : withFacts(one, { over }))),
    arrows: left,
  };
}
/** A page of which some part repeats something in the box itself. That's the one that goes along. */
const repeating = (box: Box, at: (address: string) => string): Box => ({
  ...box,
  ...(box.same !== undefined && { same: at(box.same) }),
  ...(box.inside && { inside: box.inside.map((one) => repeating(one, at)) }),
});
/** What lies over something that isn't here lies over all of this, and beside something that isn't here is nothing. */
function onItsOwn(box: Box, top: string, isTop = true): Box {
  const { over, near, inside = [] } = box;
  const isOut = over !== undefined && !isIn(over, top);
  const beside = near?.filter(({ to }) => isIn(to, top));
  const own = withFacts(box, {
    ...(isOut && { over: isTop ? undefined : top }),
    ...(near && { near: beside?.length === 0 ? undefined : beside }),
  });
  return withInside(
    own,
    inside.map((one) => onItsOwn(one, top, false)),
  );
}
/** The pages with all that a box repeats, and all that those parts repeat themselves. They lie on nothing here. */
function pagesFor(tree: Tree, path: string): readonly Box[] {
  const found = new Set<Box>();
  const look = (all: readonly Entry[]): void => {
    for (const { box } of all) {
      const isOut = box.same !== undefined && !isIn(box.same, path);
      const page = isOut && tree.boxes.find(({ name }) => name === pageOf(box.same ?? ""));
      if (page && !found.has(page)) {
        found.add(page);
        look(entriesOf(page));
      }
    }
  };
  look(entriesIn(tree, path));
  return tree.boxes
    .filter((page) => found.has(page))
    .map((page) => withFacts(page, { over: undefined, near: undefined }));
}
