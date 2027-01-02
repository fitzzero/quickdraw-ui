// What an app is made of: its parts and its pages, by the drawing that each of them comes from. Nobody writes a list of
// them. A part is whatever more than one page shows, wherever it stands.
import { nameIn, short } from "#bones/address";
import { isPair } from "#bones/names";
import { repeatedOn } from "#bones/shown-as";
import { type Box, entriesOf, isForPages, isPart, isSame, type Tree } from "#bones/tree";

/** A page of one of the drawings. */
export interface PageOf {
  readonly file: string;
  readonly name: string;
}
export interface Piece {
  /** What an address says for it, such as "frame/Frame.Sidebar". */
  readonly key: string;
  /** The drawing that it comes from, by the name that the app gives it. */
  readonly file: string;
  readonly name: string;
  readonly isPart: boolean;
  readonly tree: Tree;
  /** Where it stands in there. A back end without any page is shown as a whole, and has none. */
  readonly path: string | undefined;
  /** The same page for a phone, if somebody has drawn it. Or where the same part stands on that. */
  readonly phone: string | undefined;
  /** The pages on which one sees a part. The one for a phone is no other page. */
  readonly pages: readonly PageOf[];
}
/** The drawings of an app, by the names of their files or whatever else it calls them. */
export type Drawings = Readonly<Record<string, Tree>>;

export interface App {
  /** All of them, drawing by drawing, and in each the parts before the pages. */
  readonly pieces: readonly Piece[];
  /** The one that somebody means by its key, by its address in the drawing, or by its name with or without that of the file. */
  readonly called: (words: string) => Piece | undefined;
  /** The part that stands at this address in one of the drawings, if it is one. */
  readonly partAt: (file: string, path: string) => Piece | undefined;
}
/** Whether these words mean what stands at this address: all of it, or only its page and its name. */
const isAt = ({ file, tree }: Piece, path: string | undefined, words: string): boolean =>
  path !== undefined &&
  [path, short(tree, path, true)].some((one) => words === one || words === `${file}/${one}`);
/** Whether somebody means the one for a phone, because they name that one. */
export const isForPhone = (one: Piece, words: string): boolean => isAt(one, one.phone, words);
/** The first one of these that fits says which one somebody means. */
const WAYS: readonly ((one: Piece, words: string) => boolean)[] = [
  ({ key }, words) => key === words,
  ({ path }, words) => path === words,
  ({ file, name }, words) => `${file}/${name}` === words,
  ({ name }, words) => name === words,
  (one, words) => isAt(one, one.path, words),
  isForPhone,
];
const NOTHING = { isPart: false, path: undefined, phone: undefined, pages: [] } as const;

export function appOf(drawings: Drawings): App {
  const homeOf = homesOf(drawings);
  const uses = usesIn(drawings, homeOf);
  const pieces = Object.entries(drawings).flatMap(([file, tree]): readonly Piece[] => {
    const own = tree.boxes.filter(({ name }) => homeOf(file, name) === file);
    if (isBackEnd(tree)) {
      return [{ ...NOTHING, file, tree, key: file, name: file }];
    }
    const all = partsIn(own, (path) => uses.get(`${file}/${path}`) ?? []);
    const parts = pairedIn(own, all);
    return [
      ...parts.map((one) => partOf({ file, tree }, one, parts)),
      ...pagesIn(own).map((page) => ({
        ...{ ...NOTHING, ...page, file, tree },
        key: `${file}/${page.name}`,
      })),
    ];
  });
  const parts = new Map(
    pieces
      .filter((one) => one.isPart)
      .flatMap((one) =>
        [one.path, one.phone].flatMap((path) => (path ? [[`${one.file}/${path}`, one]] : [])),
      ),
  );
  return {
    pieces,
    called: (words) => {
      for (const way of WAYS) {
        const found = pieces.find((one) => way(one, words));
        if (found) {
          return found;
        }
      }
      return undefined;
    },
    partAt: (file, path) => parts.get(`${homeOf(file, topOf(path))}/${path}`),
  };
}
const topOf = (path: string): string => path.split(".", 1)[0] ?? path;
const isPage = ({ kind }: Box): boolean => kind === "screen";
/** It has no pages, and nobody shows a part of it anywhere. So one looks at all of it. */
const isBackEnd = ({ boxes }: Tree): boolean =>
  !boxes.some(isPage) && boxes.some((top) => entriesOf(top).some(({ box }) => isPart(box.kind)));
/** A page and the same one for a phone are one page. */
const deskOf = (boxes: readonly Box[], name: string): string =>
  boxes.find((one) => isPage(one) && isPair(one.name, name))?.name ?? name;
const phoneOf = (boxes: readonly Box[], name: string): string | undefined =>
  boxes.find((one) => isPage(one) && isPair(name, one.name))?.name;

/** Says from which drawing a box at the top comes. */
type HomeOf = (file: string, name: string) => string;
/** Several drawings can have the same frame, because each takes it from one file. It comes from the smallest of them. */
function homesOf(drawings: Drawings): HomeOf {
  const all = Object.entries(drawings).sort(
    ([, one], [, two]) => one.boxes.length - two.boxes.length,
  );
  const known = new Map<Box, string>();
  return (file, name) => {
    const own = drawings[file]?.boxes.find((one) => one.name === name);
    if (!own) {
      return file;
    }
    const isIt = (one: Box): boolean => one === own || (one.name === name && isSame(one, own));
    const home = known.get(own) ?? all.find(([, { boxes }]) => boxes.some(isIt))?.[0] ?? file;
    known.set(own, home);
    return home;
  };
}
/** On which pages one sees each part, by the key of the part. */
function usesIn(drawings: Drawings, homeOf: HomeOf): ReadonlyMap<string, readonly PageOf[]> {
  const uses = new Map<string, readonly PageOf[]>();
  for (const [file, tree] of Object.entries(drawings)) {
    for (const page of tree.boxes.filter((one) => isPage(one) && homeOf(file, one.name) === file)) {
      const name = deskOf(tree.boxes, page.name);
      for (const { path } of repeatedOn(tree, page)) {
        const key = `${homeOf(file, topOf(path))}/${path}`;
        const before = uses.get(key) ?? [];
        const isKnown = before.some((one) => one.file === file && one.name === name);
        uses.set(key, isKnown ? before : [...before, { file, name }]);
      }
    }
  }
  return uses;
}

/** Where a part stands, and which pages show it. */
interface Used {
  readonly path: string;
  /** Where the same one stands on the page for a phone. */
  readonly phone?: string;
  readonly pages: readonly PageOf[];
}
/** What lies on the board itself, and everything in a page that another page shows as well. */
function partsIn(
  own: readonly Box[],
  usesOf: (path: string) => readonly PageOf[],
): readonly Used[] {
  return own.flatMap((top): readonly Used[] => {
    if (isForPages(top)) {
      return [{ path: top.name, pages: usesOf(top.name) }];
    }
    const home = deskOf(own, top.name);
    return (isPage(top) ? entriesOf(top) : []).flatMap(({ path }) => {
      const pages = usesOf(path);
      return path !== top.name && pages.some(({ name }) => name !== home) ? [{ path, pages }] : [];
    });
  });
}
/**
 * A page and the same one for a phone can each have a part with the same name, such as "Header". Then that is one part as well,
 * and on a phone one sees the other one of the two. When a page has two parts with that name, nobody knows which one is meant.
 */
function pairedIn(own: readonly Box[], all: readonly Used[]): readonly Used[] {
  const onlyOn = (page: string | undefined, name: string): Used | undefined => {
    const [one, ...others] = all.filter(
      ({ path }) => topOf(path) === page && path !== page && nameIn(path) === name,
    );
    return others.length === 0 ? one : undefined;
  };
  const phones = new Map(
    all.flatMap((one) => {
      const [page, name] = [topOf(one.path), nameIn(one.path)];
      const other = onlyOn(page, name) === one ? onlyOn(phoneOf(own, page), name) : undefined;
      return other ? [[one, other] as const] : [];
    }),
  );
  const paired = new Set(phones.values());
  return all
    .filter((one) => !paired.has(one))
    .map((one) => {
      const { path: phone, pages = [] } = phones.get(one) ?? {};
      const isNew = ({ file, name }: PageOf): boolean =>
        !one.pages.some((known) => known.file === file && known.name === name);
      return phone === undefined
        ? one
        : { ...one, phone, pages: [...one.pages, ...pages.filter(isNew)] };
    });
}
function partOf(
  { file, tree }: Pick<Piece, "file" | "tree">,
  { path, phone, pages }: Used,
  all: readonly Used[],
): Piece {
  const name = nameIn(path);
  const isOnly = all.filter((one) => nameIn(one.path) === name).length === 1;
  const home = { file, name: deskOf(tree.boxes, topOf(path)) };
  // Where it's written, one sees it as well.
  const isElsewhere = pages.every((one) => one.file !== home.file || one.name !== home.name);
  return {
    ...{ key: `${file}/${path}`, file, tree, path, isPart: true, phone },
    name: isOnly ? name : short(tree, path, true),
    pages: path.includes(".") && isElsewhere ? [home, ...pages] : pages,
  };
}
const pagesIn = (own: readonly Box[]): readonly Pick<Piece, "path" | "name" | "phone">[] =>
  own
    .filter((one) => isPage(one) && deskOf(own, one.name) === one.name)
    .map(({ name }) => ({ path: name, name, phone: phoneOf(own, name) }));
