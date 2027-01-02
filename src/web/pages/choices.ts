// Pre-renders what somebody can have chosen on their device (`keeps` and `here.isDark`), pruning every key that a page or a look never
// asks for. Only `ahead.ts` imports this file, so an app in a browser downloads none of it.
import { prepare } from "#engine/page";
import { write, type Written } from "#twin/write";
import { type Scrollers, scrollersOf } from "#web/names";
import { lacksWord, nowAhead, openIn, type Values, type Way } from "#web/pages/address";
import {
  type AheadBody,
  type AheadLook,
  buildAheadBodies,
  buildAheadLooks,
  buildInlineMap,
  findDefaultIn,
  type ResolvedSkinInfo,
  selectActiveWindows,
  type StaticPreloads,
  staticPreloadsFor,
  type WidthSample,
  type WriteFn,
  type WrittenChoiceWindow,
} from "#web/pages/choices-emit";
import {
  type Domains,
  domainsOf,
  exploreTree,
  filteredKeeps,
  HERE_KEY,
  inTime,
  watchNow,
} from "#web/pages/choices-tree";
import { literalLookKey, type LookLoader, unwrapLook } from "#web/pages/code-of";
import { type Ground, groundOf } from "#web/pages/look";
import { type Loose, notWhileSaying, saying } from "#web/pages/visit";
import { isPromise, resolveSkin } from "#web/pages/wear";

export type {
  AheadBody,
  AheadLook,
  StaticPreloads,
  WrittenChoiceWindow,
} from "#web/pages/choices-emit";
export { inTime } from "#web/pages/choices-tree";

type Filled = Parameters<typeof write>[0];
type Skin = ResolvedSkinInfo["skin"];
interface ExploreOptions {
  readonly skin: unknown;
  readonly keeps?: Readonly<Record<string, readonly unknown[] | undefined>> | undefined;
  readonly widths?: readonly number[] | undefined;
  readonly start?: (() => Values) | undefined;
}

export interface PageChoices {
  readonly hasScope?: true | undefined;
  readonly keeps?: Readonly<Record<string, readonly unknown[]>> | undefined;
  readonly looks: readonly AheadLook[];
  readonly bodies: readonly AheadBody[];
}
export interface ExploredPage {
  readonly title: string | undefined;
  readonly seenForAbout: { readonly page: Loose; readonly now: () => Values };
  readonly ownForAbout: { readonly page: Loose; readonly now: () => Values };
  readonly isLost: boolean;
  readonly ground: Ground | undefined;
  readonly windows: readonly WrittenChoiceWindow[];
  readonly darkWindows?: readonly WrittenChoiceWindow[] | undefined;
  readonly defaultPreloads?: StaticPreloads | undefined;
  readonly choices?: PageChoices | undefined;
}
export type InFiles = readonly (readonly [file: string, exports: ReadonlySet<unknown>])[];

const LETTER = / data-letter="[^"]*"(?=[^<]* aria-label="\[|[^<]*><img\b[^<]* alt="\[)/g;
const withoutLost = (body: string, path: string): string =>
  openIn(path).length === 0
    ? body
    : body
        .replaceAll(LETTER, "")
        .replaceAll(/<img\b[^<]* src="([^"]*)"[^<]*>/g, (image, src: string) =>
          lacksWord(src, path) ? "" : image,
        );

const nothing = (): void => undefined;
interface VisitOutcome {
  readonly seenPage: Loose;
  readonly seenNow: Values;
  readonly ownNow: Values;
  readonly filled: Filled;
}
function evaluateVisit(
  rootPage: Loose,
  baseNow: Values,
  domains: Domains,
  onRead: (key: string) => void,
): VisitOutcome {
  const step = (current: Loose): readonly [Loose, Values, Filled] => {
    const watchedAround = watchNow(baseNow, domains, onRead);
    const state = saying(() => current.start?.(watchedAround, undefined)) ?? {};
    const merged = { ...state, ...baseNow };
    const watchedFull = watchNow(merged, domains, onRead);
    const shown = saying(() => current.show(watchedFull, notWhileSaying, notWhileSaying));
    return "drawing" in shown ? [current, merged, shown] : step(shown);
  };
  const [seenPage, seenNow, filled] = step(rootPage);
  return { seenPage, seenNow, ownNow: baseNow, filled };
}
function evaluateTitle(
  seenPage: Loose,
  seenNow: Values,
  domains: Domains,
  onRead: (key: string) => void,
): string {
  const { tab } = seenPage;
  if (typeof tab === "string") {
    return tab;
  }
  return saying(() => tab(watchNow(seenNow, domains, onRead)));
}

function createLookTracker(inFiles: InFiles): {
  readonly resolve: (appSkin: unknown, pageSkin: unknown, now: Values) => Promise<ResolvedSkinInfo>;
} {
  const cache = new Map<
    string | LookLoader,
    { readonly value: unknown; readonly file: string | undefined }
  >();
  const fileOfValue = (value: unknown): string | undefined =>
    inFiles.find(([, exports]) => exports.has(value))?.[0];
  return {
    resolve: async (appSkin, pageSkin, now) => {
      let foundFile: string | undefined;
      const loadLook = (loader: LookLoader, begun?: Promise<unknown>): unknown => {
        const key = literalLookKey(loader) ?? loader;
        const hit = cache.get(key);
        if (hit) {
          foundFile ??= hit.file;
          return hit.value;
        }
        return inTime(begun ?? loader()).then((mod) => {
          const value = unwrapLook(mod);
          const file = fileOfValue(mod) ?? fileOfValue(value);
          cache.set(key, { value, file });
          foundFile ??= file;
          return value;
        });
      };
      const out = resolveSkin(appSkin, pageSkin, now, loadLook);
      const skin = isPromise(out) ? await inTime(out) : out;
      foundFile ??= fileOfValue(skin);
      return { skin, lookFile: foundFile, fonts: Object.entries(skin.fonts ?? {}) };
    },
  };
}

function createWriter(path: string): WriteFn<Filled> {
  const cache = new WeakMap<Filled, WeakMap<Skin, Written & { readonly views: Scrollers }>>();
  return (filled, skin) => {
    let bySkin = cache.get(filled);
    if (!bySkin) {
      bySkin = new WeakMap();
      cache.set(filled, bySkin);
    }
    const hit = bySkin.get(skin);
    if (hit) {
      return hit;
    }
    const written = write(filled, skin);
    const body = withoutLost(written.body, path);
    const views = scrollersOf(filled.drawing, prepare(filled.drawing, filled.screen, skin));
    const entry = { ...written, body, views };
    bySkin.set(skin, entry);
    return entry;
  };
}

type WidthData = WidthSample<Filled>;

function nowForAssignment(
  way: Way<unknown>,
  initial: Values,
  assignment: ReadonlyMap<string, unknown>,
  wide: number,
): Values {
  const shared: Record<string, unknown> = { ...initial };
  for (const [name, value] of assignment) {
    if (name !== HERE_KEY) {
      shared[name] = value;
    }
  }
  return nowAhead(way, shared, wide, Boolean(assignment.get(HERE_KEY)));
}

async function exploreWidths(
  widths: readonly number[],
  way: Way<unknown>,
  page: Loose,
  options: ExploreOptions,
  initial: Values,
  domains: Domains,
  defaultTitle: string | undefined,
  tracker: ReturnType<typeof createLookTracker>,
): Promise<readonly WidthData[]> {
  const list: WidthData[] = [];
  for (const wide of widths) {
    const visits = await exploreTree(domains, (assignment, onRead) => {
      const outcome = evaluateVisit(
        page,
        nowForAssignment(way, initial, assignment, wide),
        domains,
        onRead,
      );
      const title =
        defaultTitle === undefined
          ? undefined
          : evaluateTitle(outcome.seenPage, outcome.seenNow, domains, onRead);
      return { ...outcome, title };
    });
    const skinsByPage = new Map<
      Loose,
      readonly { readonly fixed: ReadonlyMap<string, unknown>; readonly value: ResolvedSkinInfo }[]
    >();
    for (const { value } of visits) {
      if (!skinsByPage.has(value.seenPage)) {
        const skinBranches = await exploreTree(
          domains,
          (assignment, onRead) => {
            const full = nowForAssignment(way, initial, assignment, wide);
            const skinInput: Values = {
              ...initial,
              ...Object.fromEntries([...assignment].filter(([k]) => k !== HERE_KEY)),
              here: full["here"],
            };
            return tracker.resolve(
              options.skin,
              value.seenPage.skin,
              watchNow(skinInput, domains, onRead),
            );
          },
          (info) => info.skin,
        );
        skinsByPage.set(value.seenPage, skinBranches);
      }
    }
    list.push({ wide, visits, skinsByPage });
  }
  return list;
}

interface BaseExplored {
  readonly initial: Values;
  readonly firstVisit: VisitOutcome;
  readonly isLost: boolean;
  readonly defaultTitle: string | undefined;
  readonly firstSkinInfo: ResolvedSkinInfo | undefined;
}
async function prepareBase(
  way: Way<unknown>,
  page: Loose,
  options: ExploreOptions,
  lost: Loose | undefined,
  tracker: ReturnType<typeof createLookTracker>,
  onUnknown: (what: "page" | "tab" | "about", error: unknown) => void,
): Promise<BaseExplored | undefined> {
  const askSync = <T>(what: "page" | "tab" | "about", run: () => T): T | undefined => {
    try {
      return run();
    } catch (error) {
      onUnknown(what, error);
      return undefined;
    }
  };
  const initial = askSync("page", () => saying(() => options.start?.()) ?? {});
  const firstVisit =
    initial &&
    askSync("page", () =>
      evaluateVisit(
        page,
        nowForAssignment(way, initial, new Map([[HERE_KEY, false]]), 0),
        new Map(),
        nothing,
      ),
    );
  if (!initial || !firstVisit) {
    return undefined;
  }
  const isLost = firstVisit.seenPage === lost && openIn(way.path).length > 0;
  const defaultTitle = isLost
    ? undefined
    : askSync("tab", () =>
        evaluateTitle(firstVisit.seenPage, firstVisit.seenNow, new Map(), nothing),
      );
  const targetPage = isLost ? page : firstVisit.seenPage;
  let firstSkinInfo: ResolvedSkinInfo | undefined;
  try {
    firstSkinInfo = await tracker.resolve(options.skin, targetPage.skin, {
      ...initial,
      here: { ...(firstVisit.seenNow["here"] as Values), isDark: false },
    });
  } catch (error) {
    onUnknown("page", error);
  }
  return { initial, firstVisit, isLost, defaultTitle, firstSkinInfo };
}

function assembleExplored(
  base: BaseExplored,
  page: Loose,
  path: string,
  keeps: ExploreOptions["keeps"],
  builtWidths: readonly WidthData[],
  firstWidth: WidthData,
): ExploredPage {
  const { initial, firstVisit, isLost, defaultTitle } = base;
  const seenForAbout = { page: firstVisit.seenPage, now: () => firstVisit.seenNow };
  const ownForAbout = { page, now: () => firstVisit.ownNow };
  const writeOnce = createWriter(path);
  const day0 = findDefaultIn(firstWidth, initial, false);
  const night0 = findDefaultIn(firstWidth, initial, true);
  const pageGround: Ground = [groundOf(day0.skinInfo.skin)[0], groundOf(night0.skinInfo.skin)[1]];
  const unchosenDarkSplits = builtWidths.some((w) => {
    const [d, n] = [findDefaultIn(w, initial, false), findDefaultIn(w, initial, true)];
    return (
      d.skinInfo.skin !== n.skinInfo.skin ||
      writeOnce(d.visit.filled, d.skinInfo.skin).body !==
        writeOnce(n.visit.filled, n.skinInfo.skin).body ||
      (w.wide === 0 && d.visit.title !== n.visit.title)
    );
  });
  const inlineByWide = buildInlineMap(builtWidths, initial, unchosenDarkSplits, writeOnce);
  const { windows, darkWindows, activeWidths } = selectActiveWindows(
    builtWidths,
    inlineByWide,
    day0.skinInfo.skin,
    writeOnce,
  );
  const defaultPreloads = staticPreloadsFor(activeWidths, day0.skinInfo, unchosenDarkSplits);
  const looks = buildAheadLooks(
    activeWidths,
    inlineByWide,
    initial,
    day0.skinInfo.skin,
    pageGround,
    defaultPreloads,
    writeOnce,
  );
  const bodies = buildAheadBodies(
    activeWidths,
    inlineByWide,
    initial,
    defaultTitle,
    day0.skinInfo.skin,
    darkWindows.length > 0,
    writeOnce,
  );
  const usedKeys = new Set<string>(
    [...looks, ...bodies].flatMap((item) => Object.keys(item.when).filter((k) => k !== HERE_KEY)),
  );
  const keepsOut = filteredKeeps(keeps, initial, usedKeys);
  const hasScope = keeps !== undefined && Object.keys(keeps).length > 0;
  const hasChoices = looks.length > 0 || bodies.length > 0 || keepsOut !== undefined || hasScope;
  return {
    title: defaultTitle,
    seenForAbout,
    ownForAbout,
    isLost,
    ground: pageGround,
    windows,
    ...(darkWindows.length > 0 && { darkWindows }),
    ...(defaultPreloads && { defaultPreloads }),
    ...(hasChoices && {
      choices: {
        ...(hasScope && { hasScope: true }),
        ...(keepsOut && { keeps: keepsOut }),
        looks,
        bodies,
      },
    }),
  };
}

export async function explorePage(
  way: Way<unknown>,
  page: Loose,
  options: ExploreOptions,
  lost: Loose | undefined,
  inFiles: InFiles,
  onUnknown: (what: "page" | "tab" | "about", error: unknown) => void,
): Promise<ExploredPage | undefined> {
  const tracker = createLookTracker(inFiles);
  const base = await prepareBase(way, page, options, lost, tracker, onUnknown);
  if (!base) {
    return undefined;
  }
  const { initial, firstVisit, isLost, defaultTitle, firstSkinInfo } = base;
  const seenForAbout = { page: firstVisit.seenPage, now: () => firstVisit.seenNow };
  const ownForAbout = { page, now: () => firstVisit.ownNow };
  if (isLost || !firstSkinInfo) {
    return {
      title: defaultTitle,
      seenForAbout,
      ownForAbout,
      isLost,
      ground: firstSkinInfo && groundOf(firstSkinInfo.skin),
      windows: [],
    };
  }
  const widths = [0, ...new Set((options.widths ?? []).filter((w) => w > 0).sort((a, b) => a - b))];
  const domains = domainsOf(options.keeps, initial);
  let builtWidths: readonly WidthData[] | undefined;
  try {
    builtWidths = await exploreWidths(
      widths,
      way,
      page,
      options,
      initial,
      domains,
      defaultTitle,
      tracker,
    );
  } catch (error) {
    onUnknown("page", error);
  }
  const firstWidth = builtWidths?.[0];
  if (!builtWidths || !firstWidth) {
    return {
      title: defaultTitle,
      seenForAbout,
      ownForAbout,
      isLost,
      ground: groundOf(firstSkinInfo.skin),
      windows: [],
    };
  }
  return assembleExplored(base, page, way.path, options.keeps, builtWidths, firstWidth);
}
