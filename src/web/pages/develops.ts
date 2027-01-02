// While somebody develops, this stands in the place of code-of.ts: `quickdraw-ui dev` asks for it by a condition in package.json
// (`#code-of`), and a finished app has nothing of it. For all others in here, a page stays the same one, whatever becomes of its code.
// So its state, its elements and the focus stay as well.
import type { Setter } from "#engine/screen";
import { MADE_ID } from "#web/develop/made";
import type { Values } from "#web/pages/address";
import type { Here } from "#web/pages/around";
import {
  type Entry,
  inPatience,
  literalLookKey,
  type LookLoader,
  type Told,
  unwrapLook,
} from "#web/pages/code-of";
import { type Loose, safely, saying } from "#web/pages/visit";
import { isPromise, resolveSkin } from "#web/pages/wear";

export {
  type Entry,
  inPatience,
  literalLookKey,
  type LookLoader,
  PATIENCE,
  type Told,
  unwrapLook,
} from "#web/pages/code-of";

/** What each app has said about its pages. The program asks for it in Node, before any browser does (src/node/ways.ts). */
export const toldBy = new WeakMap<object, Told>();
let activeTold: Told | undefined;
export function tell(app: object, told: Told): void {
  toldBy.set(app, told);
  activeTold = told;
}
export function appScope(): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const text = document.getElementById(MADE_ID)?.textContent;
  if (!text) {
    return undefined;
  }
  try {
    const { app } = JSON.parse(text) as { readonly app?: unknown };
    return typeof app === "string" ? app : undefined;
  } catch {
    return undefined;
  }
}

let hasLookWave = false;
export function takeLookWave(): boolean {
  const was = hasLookWave;
  hasLookWave = false;
  return was;
}

/** What an app and the first script of its page (src/web/develop/changes.ts) have to say to each other. That script is there first. */
export interface Develops {
  /** The app is there now, and none of its pages has begun yet. */
  with?: (app: { readonly set: Setter<Values> }) => void;
  /** Whether somebody is on a page of it. */
  hasBegun?: () => boolean;
  /**
   * Loads the code of all pages that somebody has been to, as it is by now, and tries it with what is true right now. When that goes
   * wrong, it throws, and nothing has changed. What comes back takes it in.
   */
  renew?: () => Promise<() => void>;
  /** The page is about to load. Whichever comes next begins with what this one keeps. */
  leave?: () => void;
}

// --- what goes over to the page that loads next

interface Left {
  readonly path: string;
  /** What is each page's own: that of the address first, and then the one that stands in its place. */
  readonly states: Values[];
  /** What stands behind the `?`. The address only says it a bit later. */
  asked: Values | undefined;
  readonly shared: Values;
}
const LEFT = "quickdraw-ui: before new code";
function takeLeft(): Left | undefined {
  try {
    const left = JSON.parse(sessionStorage.getItem(LEFT) ?? "null") as Left | null;
    sessionStorage.removeItem(LEFT);
    return Array.isArray(left?.states) ? left : undefined;
  } catch {
    // Nobody may keep anything here, or nobody has a tab.
    return undefined;
  }
}
let left = takeLeft();

const isPlain = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
/** What somebody has typed or opened is a word. All else comes anew: an answer of the server, and whatever waits for one. */
const isWord = (value: unknown): boolean => typeof value === "string";
/** In what all pages share, it's also a switch, such as whether the menu is open. */
const isWordOrSwitch = (value: unknown): boolean => isWord(value) || typeof value === "boolean";
/** Only what somebody has done themselves, also a few steps further in. */
const only = (state: Values, isIt: (value: unknown) => boolean, steps = 3): Values =>
  Object.fromEntries(
    Object.entries(state).flatMap(([name, value]) => {
      if (isPlain(value)) {
        return steps > 0 ? [[name, only(value, isIt, steps - 1)]] : [];
      }
      return isIt(value) ? [[name, value]] : [];
    }),
  );
/** Whether this can stand there. Half of something never stands in the place of nothing, and no word where there's something else by now. */
const fits = (now: unknown, value: unknown): boolean =>
  isPlain(value) ? isPlain(now) : now === undefined || now === null || typeof now === typeof value;
/** Puts them back where a state still has these names. */
const into = (state: Values, kept: Values): Values => ({
  ...state,
  ...Object.fromEntries(
    Object.entries(kept)
      .filter(([name, value]) => name in state && fits(state[name], value))
      .map(([name, value]) => [name, isPlain(value) ? into(state[name] as Values, value) : value]),
  ),
});

// --- the pages

/** A page whose code can be another one tomorrow. */
interface Standing {
  /** What all others know as the page. */
  readonly page: Loose;
  /** Its code by now, and the one that has said how its state begins. */
  its: Loose;
  begun: Loose | undefined;
  /** Of all that is true there, what is its own. */
  names: readonly string[];
  /** The page that it has given for its place last. */
  inside: Standing | undefined;
}
/** By this name, what all pages share says how often there has been new code. */
const TIMES = "quickdraw-ui: new code";
export const watchLookRenew = (own: Values): void => {
  void own[TIMES];
};
/** Whoever is somewhere right now is on one of these, and can change what is true there. */
const there = new Map<Standing, Setter<Values>>();
/** By the page as the app's code has it, whichever version of it that is. */
const known = new WeakMap<Loose, Standing>();

/** All that is true there right now. */
function nowOn(set: Setter<Values> | undefined): Values {
  let now: Values = {};
  set?.((all) => {
    now = all;
    return {};
  });
  return now;
}
function begin(own: Standing, now: Values, before: Values | undefined): Values {
  const state = own.its.start?.(now, before) ?? {};
  [own.begun, own.names] = [own.its, Object.keys(state)];
  if (left?.path !== (now["here"] as Here).path) {
    left = undefined;
  }
  const words = left?.states.shift();
  return words ? into(state, words) : state;
}
function follow(own: Standing, set: Setter<Values>, now: Values): () => void {
  there.set(own, set);
  // Whoever takes this out of `now` begins anew with new code. And that can want more in its state than the old one had.
  if (now[TIMES] && own.begun !== own.its) {
    set((all) => {
      const fresh = Object.entries(saying(() => own.its.start?.(all, all)) ?? {});
      [own.begun, own.names] = [own.its, fresh.map(([name]) => name)];
      return Object.fromEntries(fresh.filter(([name]) => !(name in all)));
    });
  }
  if (left?.asked) {
    const { asked } = left;
    left.asked = undefined;
    // JSON knows no word for nothing but this one.
    set(() =>
      Object.fromEntries(Object.entries(asked).map(([name, is]) => [name, is ?? undefined])),
    );
  }
  const stop = safely(() => own.its.follow?.(set, now));
  return () => {
    there.delete(own);
    safely(() => stop?.());
  };
}
function standingOf(its: Loose): Standing {
  const before = known.get(its);
  if (before) {
    return before;
  }
  const own: Standing = {
    ...{ its, begun: undefined, names: [], inside: undefined },
    page: {
      get tab() {
        return own.its.tab;
      },
      get about() {
        return own.its.about;
      },
      get skin() {
        return own.its.skin;
      },
      start: (now, earlier) => begin(own, now, earlier),
      follow: (set, now) => follow(own, set, now),
      show: (now, set, step) => {
        const shown = own.its.show(now, set, step);
        if ("drawing" in shown) {
          own.inside = undefined;
          return shown;
        }
        own.inside = standingOf(shown);
        own.inside.its = shown;
        return own.inside.page;
      },
    },
  };
  known.set(its, own);
  return own;
}

// --- their code, and the code of their looks

type Load = Exclude<Entry, Loose>;
/** All that somebody has been to, by the way to its code. And what is on its way right now. */
const files = new Map<Load, Standing>();
const coming = new Map<Load, Promise<Loose>>();
const looks = new Map<string | LookLoader, { loader: LookLoader; value: unknown }>();
const lookComing = new Map<string | LookLoader, Promise<unknown>>();
let rehearsedLooks: ReadonlyMap<string | LookLoader, unknown> | undefined;
const lookKeyOf = (entry: LookLoader): string | LookLoader => literalLookKey(entry) ?? entry;

async function loaded(entry: Load): Promise<Loose> {
  const file = await inPatience(entry());
  if (!file?.default) {
    throw new Error("The file of a page has no `export default`");
  }
  return file.default;
}
async function firstOf(entry: Load): Promise<Loose> {
  try {
    const own = standingOf(await loaded(entry));
    files.set(entry, own);
    return own.page;
  } finally {
    coming.delete(entry);
  }
}
export function codeOf(entry: Entry): Loose | Promise<Loose> {
  if (typeof entry !== "function") {
    return standingOf(entry).page;
  }
  const own = files.get(entry)?.page ?? coming.get(entry) ?? firstOf(entry);
  if (own instanceof Promise) {
    coming.set(entry, own);
    // It can also be asked for while a hand is only near. Whoever goes there hears of a mistake.
    own.catch(() => undefined);
  }
  return own;
}

export function lookCodeOf(entry: LookLoader, begun?: Promise<unknown>): unknown {
  const key = lookKeyOf(entry);
  if (rehearsedLooks?.has(key)) {
    return rehearsedLooks.get(key);
  }
  if (looks.has(key)) {
    return looks.get(key)?.value;
  }
  const pending = lookComing.get(key);
  if (pending) {
    return pending;
  }
  const next = inPatience(begun ?? entry()).then((file) => {
    const value = unwrapLook(file);
    looks.set(key, { loader: entry, value });
    return value;
  });
  lookComing.set(key, next);
  void next.then(
    () => {
      if (lookComing.get(key) === next) {
        lookComing.delete(key);
      }
    },
    () => {
      if (lookComing.get(key) === next) {
        lookComing.delete(key);
      }
    },
  );
  return next;
}

const nothing = (): void => undefined;
/**
 * Tries this code in the place of the one that is there. When that one has another page in its place, and so has the new one, those two are
 * the same page as well: only the code is different, and nothing else has happened. All of them go into `next`.
 */
async function rehearse(
  one: Standing,
  its: Loose,
  next: Map<Standing, Loose>,
  forceLook: boolean,
): Promise<void> {
  next.set(one, its);
  if (!there.has(one) || (one.its === its && !forceLook)) {
    return;
  }
  const now = nowOn(there.get(one));
  const [all, shown] = saying(() => {
    const full = { ...its.start?.(now, now), ...now };
    for (const says of [its.tab, its.about]) {
      if (typeof says === "function") {
        says(full);
      }
    }
    return [full, its.show(full, nothing, nothing)] as const;
  });
  const appSkin = activeTold?.options.skin;
  if (appSkin !== undefined || its.skin !== undefined) {
    const skin = resolveSkin(appSkin, its.skin, all, lookCodeOf);
    if (isPromise(skin)) {
      await skin;
    }
  }
  if (!("drawing" in shown) && one.inside) {
    await rehearse(one.inside, shown, next, forceLook);
  }
}
let times = 0;
async function renew(share: Setter<Values>): Promise<() => void> {
  // Whatever is on its way is about to stand there, too.
  await Promise.allSettled([...coming.values(), ...lookComing.values()]);
  const [all, freshLooks] = await Promise.all([
    Promise.all(Array.from(files, async ([entry, one]) => [one, await loaded(entry)] as const)),
    Promise.all(
      Array.from(
        looks,
        async ([key, { loader }]) => [key, loader, unwrapLook(await inPatience(loader()))] as const,
      ),
    ),
  ]);
  const lookChanged = freshLooks.some(([key, , value]) => !Object.is(looks.get(key)?.value, value));
  const next = new Map<Standing, Loose>();
  rehearsedLooks = new Map(freshLooks.map(([key, , value]) => [key, value]));
  try {
    for (const [one, its] of all) {
      await rehearse(one, its, next, lookChanged);
    }
    if (lookChanged && all.length === 0) {
      for (const one of there.keys()) {
        await rehearse(one, one.its, next, true);
      }
    }
  } finally {
    rehearsedLooks = undefined;
  }
  return () => {
    const isSeen = [...next].some(([one, its]) => there.has(one) && one.its !== its);
    for (const [one, its] of next) {
      one.its = its;
      known.set(its, one);
    }
    for (const [key, loader, value] of freshLooks) {
      looks.set(key, { loader, value });
    }
    if (isSeen || lookChanged) {
      hasLookWave = lookChanged;
      times += 1;
      share(() => ({ [TIMES]: times }));
    }
  };
}
function leave(set: Setter<Values>): void {
  const { here: _, ...shared } = nowOn(set);
  const inner = new Set(Array.from(there.keys(), ({ inside }) => inside));
  const first = [...there.keys()].find((one) => !inner.has(one));
  const all = nowOn(first && there.get(first));
  const states: Values[] = [];
  for (let one = first; one && there.has(one); one = one.inside) {
    const { names } = one;
    const now = nowOn(there.get(one));
    states.push(only(Object.fromEntries(names.map((name) => [name, now[name]])), isWord));
  }
  const asked = Object.entries(all).flatMap(([name, value]) => {
    const isAsked = name !== "here" && !(name in shared) && !first?.names.includes(name);
    return isAsked ? [[name, value ?? null] as const] : [];
  });
  const kept: Left = {
    ...{ path: (all["here"] as Here | undefined)?.path ?? "", states },
    ...{ asked: Object.fromEntries(asked), shared: only(shared, isWordOrSwitch) },
  };
  sessionStorage.setItem(LEFT, JSON.stringify(kept));
}

const { develops } = globalThis as { develops?: Develops };
if (develops) {
  develops.with = ({ set }) => {
    const { shared } = left ?? {};
    if (shared) {
      set((now) => into(now, shared));
    }
    Object.assign(develops, {
      ...{ hasBegun: () => there.size > 0 },
      ...{ renew: () => renew(set), leave: () => leave(set) },
    } satisfies Develops);
  };
}
