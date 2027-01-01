// Whether a press in one box leads to the same as in another one, so that both of them can show the same part.
import { aloneIn, lostBeside, shownBy } from "#board/led-beside";
import { isIn, whole } from "#bones/address";
import { isClosing, type IsOn, type Lead, leadOn } from "#bones/leads";
import { seenOn } from "#bones/shown-as";
import { entries, type Tree } from "#bones/tree";
import { standsBeside, wayTo } from "#engine/nodes";

/** An arrow from something in a box. `inside` says where in there it ends, if it does. */
interface Own {
  readonly to: string;
  readonly does: string;
  readonly inside: string | undefined;
}
/** All of them, by where in there they begin. */
type Arrows = ReadonlyMap<string, readonly Own[]>;
function arrowsFrom(tree: Tree, path: string): Arrows {
  const all = new Map<string, readonly Own[]>();
  for (const { from, to, does } of tree.arrows.filter((arrow) => isIn(arrow.from, path))) {
    const at = from.slice(path.length);
    const inside = isIn(to, path) ? to.slice(path.length) : undefined;
    all.set(at, [...(all.get(at) ?? []), { to, does, inside }]);
  }
  return all;
}
/** Where a press leads, and what its arrow says. A menu that stands at its button needs no arrow. */
type Led = Lead & { readonly does?: string };
/** A press in the box at `at`, on a page that shows it. `from` says where in there. */
interface Press {
  readonly at: string;
  readonly from: string;
  readonly page: string;
}
/** Where these arrows lead then. With `isOn`, they are those of the part. */
const follow = (
  tree: Tree,
  arrows: readonly Own[],
  { at, from, page }: Press,
  isOn?: IsOn,
): readonly Led[] =>
  arrows.map(({ to, does, inside }) =>
    inside === undefined
      ? { ...leadOn(tree, page, { from: at + from, to }, isOn), does }
      : { path: at + inside, page, does },
  );
const isSameLed = (now: Led, then: Led | undefined): boolean =>
  now.path === then?.path &&
  now.page === then.page &&
  (now.does === undefined ? !isClosing(then.does ?? "") : now.does === then.does);

/** What one sees on which page of a drawing. */
export class Pages {
  private readonly all: readonly (readonly [page: string, shows: (path: string) => boolean])[];
  /** Everything that stands at a button, such as its menu. */
  private readonly menus: readonly (readonly [button: string, menu: string])[];
  /** Everything that lies on top of something, and what that shows. */
  readonly tops: ReadonlySet<string>;
  constructor(tree: Tree) {
    this.all = tree.boxes.map((page) => [page.name, seenOn(tree, page)]);
    const tops = new Set<string>();
    this.tops = tops;
    this.menus = entries(tree).flatMap(({ path, box }) => {
      const menu = whole(tree, box);
      if (menu.over !== undefined) {
        [path, ...shownBy(tree, path)].forEach((one) => tops.add(one));
      }
      const near = standsBeside(menu) && menu.onlyIn === undefined ? (menu.near ?? []) : [];
      return near.flatMap(({ side, to }) => (wayTo(side) ? [[to, path] as const] : []));
    });
  }
  /** The names of those that show the box at this address. */
  with(path: string): readonly string[] {
    return this.all.flatMap(([page, shows]) => (shows(path) ? [page] : []));
  }
  /** Whether something stands at a box like that, on any page. */
  hasMenuAt(isIt: (button: string) => boolean): boolean {
    return this.menus.some(([button]) => isIt(button));
  }
  menuAt(button: string, page: string): string | undefined {
    const all = this.menus.flatMap(([at, menu]) =>
      at === button && this.with(menu).includes(page) ? [menu] : [],
    );
    // A page for a phone can show the menu of the one for a desk. Then it's the box on this page that is meant.
    return all.find((menu) => isIn(menu, page)) ?? all[0];
  }
}
/**
 * Those of these boxes that can show the one at `path` while every press on every page leads to the same as before. When only one of them
 * has an arrow somewhere, it counts for all.
 */
export function ledAlike<One extends { readonly path: string }>(
  tree: Tree,
  path: string,
  all: readonly One[],
): readonly One[] {
  if (all.length === 0) {
    return all;
  }
  const pages = new Pages(tree);
  const then = new Set([path, ...all.map((one) => one.path)].flatMap((one) => pages.with(one)));
  /** Whether each press in the box at `at` still leads to the same, once the part has these arrows. */
  const isKept = (at: string, arrows: Arrows): boolean => {
    const own = arrowsFrom(tree, at);
    return pages.with(at).every((page) =>
      [...arrows].every(([from, will]) => {
        const press = { at, from, page };
        const menu = own.has(from) ? undefined : pages.menuAt(at + from, page);
        const now =
          menu === undefined ? follow(tree, own.get(from) ?? [], press) : [{ path: menu, page }];
        const next = follow(tree, will, press, ({ name }) => then.has(name));
        const isSame = now.length === next.length && now.every((one, k) => isSameLed(one, next[k]));
        return isSame || now.length === 0;
      }),
    );
  };
  const isAlone = aloneIn(tree);
  const will = new Map(arrowsFrom(tree, path));
  for (const one of all) {
    for (const [from, arrows] of arrowsFrom(tree, one.path)) {
      // Where the first one has a menu at its button, an arrow of another one has to open that as well.
      if (!will.has(from) && isKept(path, new Map([[from, arrows]]))) {
        will.set(from, arrows);
      }
    }
  }
  const left = all.filter(
    ({ path: at }) =>
      [...arrowsFrom(tree, at).keys()].every((from) => will.has(from)) &&
      [...will.keys()].every((from) => isAlone(at + from) && isAlone(path + from)) &&
      isKept(at, will),
  );
  // Once those agree with each other, all that is beside them has to as well.
  const isAgreed = left.length === all.length;
  const lost = isAgreed ? lostBeside({ tree, pages, isAlone, then }, path, all) : undefined;
  const kept = lost ? all.filter((one) => !lost.has(one.path)) : left;
  // On a page for a phone, it matters whether the page for a desk shows it as well. So this asks again without the others.
  return kept.length === all.length ? all : ledAlike(tree, path, kept);
}
