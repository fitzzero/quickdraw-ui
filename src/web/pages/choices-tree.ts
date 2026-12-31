// Decision-tree exploration over device-kept values (`keeps`) and `here.isDark`. Only keys actually read on an execution path split that
// path, and sibling branches that end with the same value collapse back into one.
import type { Skin } from "#skin/skin";
import type { Sheet } from "#twin/sheets";
import type { ChoiceWhen } from "#web/early";
import type { Values } from "#web/pages/address";
import type { KeepsMap } from "#web/pages/device";
import type { Loose } from "#web/pages/visit";

export const HERE_KEY = "here";
const MAX_BRANCHES = 256;
const PATIENCE = 3000;

export interface Branch<T> {
  readonly fixed: ReadonlyMap<string, unknown>;
  readonly value: T;
}
export type Domains = ReadonlyMap<string, readonly unknown[]>;

export const inTime = <T>(coming: T | Promise<T>): Promise<T> =>
  new Promise((then, fail) => {
    const timer = setTimeout(fail, PATIENCE, new Error("it waits for something that never comes"));
    Promise.resolve(coming)
      .then(then, fail)
      .finally(() => clearTimeout(timer));
  });

/** Wraps `now` so reading any branchable key in `keeps` or `here.isDark` records that key in the order it was asked for. */
export function watchNow(base: Values, domains: Domains, onRead: (key: string) => void): Values {
  const rawHere = base["here"] as Values;
  const hereProxy = new Proxy(rawHere, {
    get(target, prop: string) {
      if (prop === "isDark" && domains.has(HERE_KEY)) {
        onRead(HERE_KEY);
      }
      return target[prop];
    },
  });
  return new Proxy(base, {
    get(target, prop: string) {
      if (prop === "here") {
        return hereProxy;
      }
      if (typeof prop === "string" && domains.has(prop)) {
        onRead(prop);
      }
      return target[prop];
    },
  });
}

function canCollapse<T>(
  groups: readonly (readonly Branch<T>[])[],
  prefixSize: number,
  keyOfResult: ((value: T) => unknown) | undefined,
): Branch<T> | undefined {
  const firstGroup = groups[0];
  const first = firstGroup?.length === 1 ? firstGroup[0] : undefined;
  if (!keyOfResult || !first) {
    return undefined;
  }
  const target = keyOfResult(first.value);
  const allMatch = groups.every((group) => {
    const single = group.length === 1 ? group[0] : undefined;
    return (
      single !== undefined &&
      single.fixed.size === prefixSize + 1 &&
      Object.is(keyOfResult(single.value), target)
    );
  });
  return allMatch ? first : undefined;
}

/** Explores a function across `domains`, splitting only on keys that the function actually reads on each path. */
export function exploreTree<T>(
  domains: Domains,
  run: (assignment: ReadonlyMap<string, unknown>, onRead: (key: string) => void) => T | Promise<T>,
  keyOfResult?: (value: T) => unknown,
): Promise<readonly Branch<T>[]> {
  let count = 0;
  const fullAssignment = (fixed: ReadonlyMap<string, unknown>): Map<string, unknown> => {
    const all = new Map<string, unknown>();
    for (const [name, values] of domains) {
      all.set(name, fixed.has(name) ? fixed.get(name) : values[0]);
    }
    return all;
  };
  const walk = async (fixed: ReadonlyMap<string, unknown>): Promise<readonly Branch<T>[]> => {
    count += 1;
    const readOrder: string[] = [];
    const onRead = (key: string): void => {
      if (!fixed.has(key) && !readOrder.includes(key)) {
        readOrder.push(key);
      }
    };
    const value = await run(fullAssignment(fixed), onRead);
    if (readOrder.length === 0 || count >= MAX_BRANCHES) {
      return [{ fixed, value }];
    }
    return expandAt(fixed, readOrder, 0, value);
  };
  const expandAt = async (
    prefix: ReadonlyMap<string, unknown>,
    readOrder: readonly string[],
    index: number,
    defaultValue: T,
  ): Promise<readonly Branch<T>[]> => {
    const key = readOrder[index];
    if (key === undefined) {
      return [{ fixed: prefix, value: defaultValue }];
    }
    const domain = domains.get(key) ?? [];
    const withDefault = new Map(prefix);
    withDefault.set(key, domain[0]);
    const groups: (readonly Branch<T>[])[] = [
      await expandAt(withDefault, readOrder, index + 1, defaultValue),
    ];
    for (const option of domain.slice(1)) {
      if (count >= MAX_BRANCHES) {
        break;
      }
      const nextFixed = new Map(prefix);
      nextFixed.set(key, option);
      groups.push(await walk(nextFixed));
    }
    const collapsed =
      groups.length === domain.length ? canCollapse(groups, prefix.size, keyOfResult) : undefined;
    return collapsed ? [{ fixed: prefix, value: collapsed.value }] : groups.flat();
  };
  return walk(new Map());
}

export function domainsOf(keeps: KeepsMap | undefined, initial: Values): Domains {
  const map = new Map<string, readonly unknown[]>();
  for (const [name, allowed] of Object.entries(keeps ?? {})) {
    if (!allowed || allowed.length === 0) {
      continue;
    }
    const startVal = initial[name];
    const others = allowed.filter((one) => !Object.is(one, startVal));
    if (others.length > 0) {
      map.set(name, [startVal, ...others]);
    }
  }
  map.set(HERE_KEY, [false, true]);
  return map;
}

export function filteredKeeps(
  keeps: KeepsMap | undefined,
  initial: Values,
  usedKeys: ReadonlySet<string>,
): Readonly<Record<string, readonly unknown[]>> | undefined {
  if (!keeps) {
    return undefined;
  }
  const entries = Object.entries(keeps).flatMap(([name, allowed]) => {
    if (!usedKeys.has(name)) {
      return [];
    }
    const nonDefault = (allowed ?? []).filter((one) => !Object.is(one, initial[name]));
    return nonDefault.length > 0 ? [[name, nonDefault] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function serializeWhen(fixed: ReadonlyMap<string, unknown>, initial: Values): ChoiceWhen {
  return Object.fromEntries(
    [...fixed].map(([name, value]) => [
      name,
      name === HERE_KEY ? value : Object.is(value, initial[name]) ? null : value,
    ]),
  );
}

export const isUnchosen = (fixed: ReadonlyMap<string, unknown>, initial: Values): boolean =>
  [...fixed].every(([name, value]) => name === HERE_KEY || Object.is(value, initial[name]));

export const matchesDefault = (
  fixed: ReadonlyMap<string, unknown>,
  initial: Values,
  isDark: boolean,
): boolean =>
  [...fixed].every(([name, value]) =>
    name === HERE_KEY ? value === isDark : Object.is(value, initial[name]),
  );

export function mergePredicates(
  one: ReadonlyMap<string, unknown>,
  other: ReadonlyMap<string, unknown>,
): ReadonlyMap<string, unknown> | undefined {
  const merged = new Map(one);
  for (const [name, value] of other) {
    if (merged.has(name) && !Object.is(merged.get(name), value)) {
      return undefined;
    }
    merged.set(name, value);
  }
  return merged;
}

export const predicateKey = (fixed: ReadonlyMap<string, unknown>, initial: Values): string =>
  JSON.stringify(
    [...fixed.keys()]
      .sort()
      .map((k) => [
        k,
        k === HERE_KEY ? fixed.get(k) : Object.is(fixed.get(k), initial[k]) ? null : fixed.get(k),
      ]),
  );

export type FontPair = readonly [family: string, url: string];
export interface StaticPreloads {
  readonly lookFile?: string | undefined;
  readonly fonts: readonly string[];
}
export interface ResolvedSkinInfo {
  readonly skin: Skin;
  readonly lookFile: string | undefined;
  readonly fonts: readonly FontPair[];
}
export interface VisitSample<F> {
  readonly seenPage: Loose;
  readonly filled: F;
  readonly title: string | undefined;
}
export interface WidthSample<F> {
  readonly wide: number;
  readonly visits: readonly Branch<VisitSample<F>>[];
  readonly skinsByPage: ReadonlyMap<Loose, readonly Branch<ResolvedSkinInfo>[]>;
}

function sheetRule({ rules, when }: Sheet): string {
  if (when === undefined) {
    return rules;
  }
  const query = `${when === "day" ? "not all and " : ""}(prefers-color-scheme:dark)`;
  return `@media ${query}{\n${rules}\n}`;
}
export const splitCss = (
  sheets: readonly Sheet[],
): { readonly sizeCss: string; readonly colorCss: string } => ({
  sizeCss: sheets
    .filter((one) => !one.isColors)
    .map(sheetRule)
    .join("\n"),
  colorCss: sheets
    .filter((one) => Boolean(one.isColors))
    .map(sheetRule)
    .join("\n"),
});

export function mergedInlineSheets(
  daySheets: readonly Sheet[],
  nightSheets: readonly Sheet[],
): readonly Sheet[] {
  const dayActive = daySheets.filter((s) => s.when !== "night");
  const nightActive = nightSheets.filter((s) => s.when !== "day");
  const usedNight = new Set<number>();
  const out: Sheet[] = [];
  for (const day of dayActive) {
    const sharedIdx = nightActive.findIndex(
      (night, idx) =>
        !usedNight.has(idx) &&
        Boolean(night.isColors) === Boolean(day.isColors) &&
        night.rules === day.rules,
    );
    if (sharedIdx >= 0) {
      usedNight.add(sharedIdx);
      out.push({ rules: day.rules, ...(day.isColors && { isColors: true }) });
    } else {
      out.push({ rules: day.rules, when: "day", ...(day.isColors && { isColors: true }) });
    }
  }
  nightActive.forEach((night, idx) => {
    if (!usedNight.has(idx)) {
      out.push({ rules: night.rules, when: "night", ...(night.isColors && { isColors: true }) });
    }
  });
  return out;
}

export function findDefaultIn<F>(
  data: WidthSample<F>,
  initial: Values,
  isDark: boolean,
): { readonly visit: VisitSample<F>; readonly skinInfo: ResolvedSkinInfo } {
  const v = data.visits.find((b) => matchesDefault(b.fixed, initial, isDark)) ?? data.visits[0];
  const skins = v ? (data.skinsByPage.get(v.value.seenPage) ?? []) : [];
  const s = skins.find((b) => matchesDefault(b.fixed, initial, isDark)) ?? skins[0];
  if (!v || !s) {
    throw new Error("Missing default branch");
  }
  return { visit: v.value, skinInfo: s.value };
}

export function staticPreloadsFor<F>(
  activeWidths: readonly WidthSample<F>[],
  day0Info: ResolvedSkinInfo,
  unchosenDarkSplits: boolean,
): StaticPreloads | undefined {
  const preloadSigs = new Set<string>();
  for (const data of activeWidths) {
    for (const branches of data.skinsByPage.values()) {
      for (const b of branches) {
        preloadSigs.add(JSON.stringify([b.value.lookFile ?? "", b.value.fonts]));
      }
    }
  }
  const hasAny = Boolean(day0Info.lookFile || day0Info.fonts.length > 0);
  return preloadSigs.size <= 1 && !unchosenDarkSplits && hasAny
    ? { lookFile: day0Info.lookFile, fonts: day0Info.fonts.map(([, url]) => url) }
    : undefined;
}
