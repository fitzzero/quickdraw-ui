// What is around every page: what all of them share, and where somebody is, in which window.
import type { Setter } from "#engine/screen";
import type { Values } from "#web/pages/address";
import { notWhileSaying } from "#web/pages/visit";

export interface Here {
  readonly path: string;
  readonly from: string | undefined;
  readonly wide: number;
  readonly isDark: boolean;
  readonly goingTo: string | undefined;
}
export interface Around {
  readonly now: () => Values & { readonly here: Here };
  /** Changes what all pages share. */
  readonly share: Setter<Values>;
  /** Somebody is somewhere else, or in another window. The page only hears of it if somebody tells it. */
  readonly move: (change: Partial<Here>) => void;
  /** The next page takes long. Without an address, nobody waits any more. */
  readonly wait: (goingTo?: string) => void;
}
/** Listens to something for as long as the app is there. */
export type On = (where: EventTarget, names: string, then: (event: Event) => void) => void;

/** `hear` is told whatever is another one, for the page that is there. */
export function aroundWith(
  shared: Values,
  widths: readonly number[],
  on: On,
  hear: (change: Values) => void,
): Around {
  const wider = widths.map((wide) => [wide, matchMedia(`(min-width:${wide}px)`)] as const);
  const dark =
    typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined;
  const wideNow = (): number =>
    Math.max(0, ...wider.map(([wide, { matches }]) => (matches ? wide : 0)));
  let here: Here = {
    path: "",
    from: undefined,
    wide: wideNow(),
    isDark: dark?.matches ?? false,
    goingTo: undefined,
  };
  let now = { ...shared, here };
  const move = (change: Partial<Here>): void => {
    here = { ...here, ...change };
    now = { ...now, here };
  };
  /** The page that is there hears of this, if it's another one. */
  const tell = (change: Partial<Here>): void => {
    const names = Object.keys(change) as (keyof Here)[];
    if (names.some((name) => here[name] !== change[name])) {
      move(change);
      hear({ here });
    }
  };
  for (const [, is] of wider) {
    on(is, "change", () => tell({ wide: wideNow() }));
  }
  if (dark) {
    on(dark, "change", () => tell({ isDark: dark.matches }));
  }
  return {
    now: () => now,
    move,
    share: (change) => {
      notWhileSaying();
      const next = change(now);
      now = { ...now, ...next };
      hear(next);
    },
    wait: (goingTo) => tell({ goingTo }),
  };
}
