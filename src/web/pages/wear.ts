// Which look a page wears, how its file and its letters arrive before a wave begins, and where somebody has pressed for that wave.
import {
  literalLookKey,
  lookCodeOf,
  type LookLoader,
  takeLookWave,
  watchLookRenew,
} from "#code-of";
import type { Point } from "#engine/shape";
import type { Skin } from "#skin/skin";
import { earlyOn } from "#web/early";
import { usedAt } from "#web/focus";
import type { Values } from "#web/pages/address";
import { type Again, again, only } from "#web/pages/taken";
import { saying, type Visit } from "#web/pages/visit";

export type LoadLook = (entry: LookLoader, begun?: Promise<unknown>) => unknown;

export const isInitialBody = (root: Element): boolean => Boolean(earlyOn(root)?.isInitial);
export const isPromise = (value: unknown): value is Promise<unknown> =>
  typeof value === "object" && value !== null && "then" in value;
const isSkin = (value: unknown): value is Skin =>
  typeof value === "object" && value !== null && "paper" in value && "words" in value;
function assertSkin(value: unknown): Skin {
  if (!isSkin(value)) {
    throw new Error("The file of a look has no `export default`");
  }
  return value;
}

const knownLoaders = new WeakSet<LookLoader>();
const provenLiterals = new Set<string>();
function stepEntry(entry: unknown, args: readonly unknown[], loadLook: LoadLook): unknown {
  if (typeof entry !== "function") {
    return entry;
  }
  const fn = entry as LookLoader;
  const lit = fn.length === 0 ? literalLookKey(fn) : undefined;
  if (knownLoaders.has(fn) || (lit !== undefined && provenLiterals.has(lit))) {
    return loadLook(fn);
  }
  const out = saying(() => (entry as (...a: readonly unknown[]) => unknown)(...args));
  if (isPromise(out)) {
    knownLoaders.add(fn);
    if (lit !== undefined) {
      provenLiterals.add(lit);
    }
    return loadLook(fn, out);
  }
  return typeof out === "function" && out.length === 0 ? stepEntry(out, [], loadLook) : out;
}

function resolveAppLook(
  appSkin: unknown,
  pageSkin: unknown,
  now: Values,
  loadLook: LoadLook,
): unknown {
  if (appSkin === undefined) {
    return undefined;
  }
  const takesLook = typeof pageSkin === "function" && pageSkin.length >= 2;
  try {
    const out = stepEntry(appSkin, [now], loadLook);
    const isUsable = isSkin(out) || typeof out === "function" || isPromise(out);
    return takesLook && !isUsable ? appSkin : out;
  } catch (error) {
    if (takesLook) {
      return appSkin;
    }
    throw error;
  }
}

export function resolveSkin(
  appSkin: unknown,
  pageSkin: unknown,
  now: Values,
  loadLook: LoadLook = lookCodeOf,
  fallback?: Skin,
): Skin | Promise<Skin> {
  try {
    if (pageSkin !== undefined && typeof pageSkin !== "function") {
      return assertSkin(pageSkin);
    }
    const appLook = resolveAppLook(appSkin, pageSkin, now, loadLook);
    const finish = (look: unknown): Skin | Promise<Skin> => {
      if (pageSkin === undefined) {
        return assertSkin(look);
      }
      const res = stepEntry(pageSkin, [now, look], loadLook);
      return isPromise(res) ? res.then(assertSkin) : assertSkin(res);
    };
    return isPromise(appLook) ? appLook.then(finish) : finish(appLook);
  } catch (error) {
    if (fallback) {
      return fallback;
    }
    throw error;
  }
}

const loadedFonts = new Set<string>();
function withFonts(skin: Skin, accept: (s: Skin) => Skin): Skin | Promise<Skin> {
  if (typeof FontFace === "undefined" || typeof document === "undefined" || !document.fonts) {
    return accept(skin);
  }
  const todo = Object.entries(skin.fonts ?? {}).filter(([f, u]) => !loadedFonts.has(`${f}\0${u}`));
  if (todo.length === 0) {
    return accept(skin);
  }
  return Promise.allSettled(
    todo.map(([family, url]) => {
      const key = `${family}\0${url}`;
      loadedFonts.add(key);
      const face = new FontFace(family, `url("${url}")`, { weight: "1 1000" });
      document.fonts.add(face);
      return face.load().catch((error: unknown) => {
        loadedFonts.delete(key);
        throw error;
      });
    }),
  ).then(() => accept(skin));
}

const SWITCH = '[role="switch"],input[type="checkbox"]';
const centerOf = (el: Element): Point | undefined => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return width > 0 || height > 0 ? [left + width / 2, top + height / 2] : undefined;
};
export function pressOriginIn(root: HTMLElement): {
  readonly take: () => Point | undefined;
  readonly close: () => void;
} {
  const over = new AbortController();
  let pressed: Point | undefined;
  let stamp = 0;
  const setPoint = (point: Point | undefined): void => {
    pressed = point;
    const own = ++stamp;
    setTimeout(() => {
      if (stamp === own) {
        pressed = undefined;
      }
    }, 0);
  };
  const early = [...(earlyOn(root)?.used.keys() ?? [])].at(-1);
  if (early && !early.matches(SWITCH)) {
    setPoint(centerOf(early));
  }
  root.addEventListener(
    "click",
    (e) => {
      const used = e.target instanceof Element ? usedAt(e.target) : undefined;
      setPoint(
        !used || used.matches(SWITCH)
          ? undefined
          : e.detail > 0
            ? [e.clientX, e.clientY]
            : centerOf(used),
      );
    },
    { capture: true, signal: over.signal },
  );
  return {
    take: () => {
      if (takeLookWave()) {
        return [0, 0];
      }
      const p = pressed;
      pressed = undefined;
      return p;
    },
    close: () => over.abort(),
  };
}

export interface Looks {
  readonly of: (visit: Visit) => Skin;
  readonly resolve: (visit: Visit) => Skin | Promise<Skin>;
  readonly warm: (pageSkin: unknown, sharedNow: Values) => Skin | Promise<Skin>;
  readonly put: (skin: Skin) => void;
}
export function looksWith(usual: unknown, shared: () => Values): Looks {
  let cached: readonly [pageSkin: unknown, run: Again<Skin | Promise<Skin>>] | undefined;
  let [said, worn]: (Skin | undefined)[] = [];
  const accept = (skin: Skin): Skin => {
    [said, worn] = [skin, skin === said ? (worn ?? skin) : skin];
    return worn;
  };
  const compute = ({ page, now }: Visit): Skin | Promise<Skin> => {
    let run = cached && cached[0] === page.skin ? cached[1] : undefined;
    if (!run) {
      run = again((own) => {
        watchLookRenew(own);
        return resolveSkin(usual, page.skin, own, lookCodeOf, worn ?? said);
      });
      cached = [page.skin, run];
    }
    const res = run.of(only(shared(), now())) ?? (worn as Skin);
    if (isPromise(res)) {
      cached = undefined;
    }
    return res;
  };
  const withLoadedFonts = (raw: Skin | Promise<Skin>, onReady: (s: Skin) => Skin) =>
    isPromise(raw) ? raw.then((skin) => withFonts(skin, onReady)) : withFonts(raw, onReady);
  return {
    of: (visit) => {
      const raw = compute(visit);
      return isPromise(raw) ? (worn as Skin) : accept(raw);
    },
    resolve: (visit) => withLoadedFonts(compute(visit), accept),
    warm: (pageSkin, sharedNow) =>
      withLoadedFonts(resolveSkin(usual, pageSkin, sharedNow, lookCodeOf, worn ?? said), accept),
    put: (skin) => {
      worn = skin;
    },
  };
}
