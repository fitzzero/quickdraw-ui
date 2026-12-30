// A box goes out of a board as a text, for another board or for a chat. What comes back is in `paste.ts`.
import { away } from "#board/away";
import { freeName } from "#board/fit";
import { mapBox, now } from "#board/follow";
import { entriesIn, entryAt, isIn, whole } from "#bones/address";
import { withFacts, withInside } from "#bones/anew";
import { change } from "#bones/change";
import { forNobody } from "#bones/fields";
import { writeText, writeWith } from "#bones/text";
import {
  type Box,
  entriesOf,
  type Entry,
  isForPages,
  isMistake,
  type Tree,
  WRONG,
} from "#bones/tree";

/** The text of a box and all that's in it. Whatever is `same as` something outside of it is spelled out. */
export const clipOf = (tree: Tree, path: string): string =>
  entryAt(tree, path) ? writeText(alone(tree, [path])) : "";

/**
 * The same as it stands on this board: whatever it repeats is still there, and so are the boxes that its arrows lead
 * to. Before the address of such a box stands a /, as before no name. With `isCut`, the arrows that lead to it come
 * along as well, because nobody else has them any more. Several come one after another.
 */
export function clipHere(tree: Tree, path: string | readonly string[], isCut = false): string {
  const all = entriesAt(tree, typeof path === "string" ? [path] : path);
  const names = distinct(all);
  const isHere = (address: string): boolean => all.some((one) => isIn(address, one.path));
  const moved = new Map(all.map((one, k) => [one.path, names[k] ?? ""]));
  const at = (address: string): string => (isHere(address) ? now(address, moved) : `/${address}`);
  const arrows = tree.arrows
    .filter(({ from, to }) => isHere(from) || (isCut && isHere(to)))
    .map((arrow) => ({ ...arrow, from: at(arrow.from), to: at(arrow.to) }));
  const boxes = all.map(({ box }, k) => ({ ...mapBox(box, at), name: names[k] ?? box.name }));
  return boxes.length > 0 ? writeWith({ boxes, arrows }, (address) => address) : "";
}

/** A sentence as it stands on the board. Whatever its words are, it comes back as one. */
export const clipNote = (says: string): string => `write ${JSON.stringify(says)}`;

const pageOf = (path: string): string => path.split(".")[0] ?? path;
const entriesAt = (tree: Tree, paths: readonly string[]): readonly Entry[] =>
  paths.flatMap((path) => entryAt(tree, path) ?? []);
/** What they are called side by side. Two boxes in different places can have the same name. */
const distinct = (all: readonly Pick<Entry, "box">[], others: readonly Box[] = []): string[] =>
  all.reduce<string[]>((so, { box: { name } }) => {
    const before = so.map((one) => ({ name: one }));
    return [...so, freeName(name, others, before)];
  }, []);

/**
 * Boxes on a board of their own. The pages that they repeat something of come along at first. Then they go again, and as
 * always when somebody deletes a page, whoever repeats a part of it gets that.
 */
export function alone(tree: Tree, paths: readonly string[]): Tree {
  const own = entriesAt(tree, paths);
  const pages = pagesFor(tree, paths);
  const names = distinct(own);
  const first = distinct(
    names.map((name) => ({ box: { name } })),
    pages,
  );
  const moved = new Map(own.map(({ path }, k) => [path, first[k] ?? ""]));
  const at = (address: string): string => now(address, moved);
  const isOwn = (address: string): boolean => paths.some((path) => isIn(address, path));
  const comes = (address: string): boolean =>
    isOwn(address) || pages.some((page) => isIn(address, page.name));
  // An arrow that begins or ends at the box means this one, and not the one that is still in its page.
  const arrows = tree.arrows
    .filter(({ from, to }) => comes(from) && comes(to))
    .map((arrow) => ({ ...arrow, from: at(arrow.from), to: at(arrow.to) }));
  // Nothing is around it here, so there is no state that it could be there for, but that of a field that comes along.
  // And what is outside of it can only be seen by the old addresses: a page can have a box with its own name.
  const boxes = own.map(({ box, path }, k) => {
    const one = { ...mapBox(onItsOwn(box, path, isOwn), at), name: first[k] ?? box.name };
    return withFacts(one, { onlyIn: isMistake(one) ? WRONG : undefined });
  });
  // On a page that comes along, everything means what is there, also the box that somebody copies. A menu can't stand at the
  // copy, which lies beside that page. And something can stand at a box of a part that nobody shows here, as long as that is one
  // for any page.
  const isThere = (address: string): boolean => pages.some(({ name }) => isIn(address, name));
  const canPoint = (address: string): boolean =>
    isThere(address) || own.some(({ box, path }) => isForPages(box) && isIn(address, path));
  const there = (address: string): string => (isThere(address) ? address : at(address));
  const others = pages.map((page) => mapBox(onItsOwn(page, page.name, canPoint), there));
  const all: Tree = { boxes: [...boxes, ...others], arrows };
  const last = pages.reduce((so, page) => change(so, away(so, page.name).changes).tree, all);
  const { boxes: named, arrows: left } = change(
    last,
    names.map((name, k) => ({ do: "rename", box: first[k] ?? name, name })),
  ).tree;
  // Whoever reads it sees that it lies on top of a page. Wherever somebody pastes it, there is one again. A borrowed box doesn't
  // say so itself, and it lies on the page that borrows it.
  const overOf = ({ box, path }: Entry): string | undefined => {
    const { over } = path.includes(".") ? whole(tree, box) : box;
    return over === undefined || isOwn(over) ? undefined : pageOf(box.over ?? path);
  };
  return {
    boxes: named.map((one, k) => {
      const entry = own[k];
      const over = entry && overOf(entry);
      return over === undefined ? one : withFacts(one, { over });
    }),
    arrows: left,
  };
}
/**
 * What lies over something that isn't here lies over all of this, and beside something that isn't here is nothing. Nor is a text for
 * a field that isn't.
 */
function onItsOwn(all: Box, top: string, isHere: (address: string) => boolean, isTop = true): Box {
  const box = all.for === undefined || isHere(all.for) ? all : forNobody(all);
  const { over, near, inside = [] } = box;
  const isOut = over !== undefined && !isHere(over);
  const beside = near?.filter(({ to }) => isHere(to));
  const own = withFacts(box, {
    ...(isOut && { over: isTop ? undefined : top }),
    ...(near && { near: beside?.length === 0 ? undefined : beside }),
  });
  return withInside(
    own,
    inside.map((one) => onItsOwn(one, top, isHere, false)),
  );
}
/** The pages with all that these repeat, and all that those parts repeat themselves. They lie on nothing here. */
function pagesFor(tree: Tree, paths: readonly string[]): readonly Box[] {
  const found = new Set<Box>();
  const look = (all: readonly Entry[]): void => {
    for (const { box } of all) {
      const { same } = box;
      const isOut = same !== undefined && !paths.some((path) => isIn(same, path));
      const page = isOut && tree.boxes.find(({ name }) => name === pageOf(same));
      if (page && !found.has(page)) {
        found.add(page);
        look(entriesOf(page));
      }
    }
  };
  paths.forEach((path) => look(entriesIn(tree, path)));
  return tree.boxes
    .filter((page) => found.has(page))
    .map((page) => withFacts(page, { over: undefined, near: undefined }));
}
