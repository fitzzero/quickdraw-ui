// Formats CSS and HTML deltas for pre-rendered device choices (`keeps` and `here.isDark`), comparing each branch against the inline
// unchosen picture so nothing identical is emitted twice.
import type { Skin } from "#skin/skin";
import { type Sheet, sheetHtml } from "#twin/sheets";
import type { Written } from "#twin/write";
import type { Scrollers } from "#web/names";
import type { Values } from "#web/pages/address";
import {
  type Branch,
  HERE_KEY,
  isUnchosen,
  matchesDefault,
  mergePredicates,
  predicateKey,
  serializeWhen,
} from "#web/pages/choices-tree";
import { type Ground, groundOf, LOOK, lookOf, type Scheme, schemeOf } from "#web/pages/look";
import type { Loose } from "#web/pages/visit";

type ChoiceWhen = ReturnType<typeof serializeWhen>;

export interface StaticPreloads {
  readonly lookFile?: string | undefined;
  readonly fonts: readonly string[];
}
export interface AheadSheet {
  readonly wide: number;
  readonly sizeCss?: string | undefined;
  readonly colorCss?: string | undefined;
}
export type FontPair = readonly [family: string, url: string];
export interface AheadLook {
  readonly when: ChoiceWhen;
  readonly widths: readonly number[];
  readonly ground?: readonly [day: string, night: string, scheme: Scheme] | undefined;
  readonly lookFile?: string | undefined;
  readonly fonts: readonly FontPair[];
  readonly look?: string | undefined;
  readonly sheets: readonly AheadSheet[];
}
export interface AheadBodyWindow {
  readonly wide: number;
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  readonly views?: Scrollers | undefined;
}
export interface AheadBody {
  readonly when: ChoiceWhen;
  readonly widths: readonly number[];
  readonly title?: string | undefined;
  readonly dark?: true | undefined;
  readonly windows: readonly AheadBodyWindow[];
}
export interface WrittenChoiceWindow {
  readonly wide: number;
  readonly head: string;
  readonly body: string;
  readonly views: Scrollers;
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
export interface InlineWide {
  readonly head: string;
  readonly body: string;
  readonly views: Scrollers;
  readonly sizeCss: string;
  readonly colorCss: string;
  readonly darkWindow?: WrittenChoiceWindow | undefined;
}
export type WriteFn<F> = (filled: F, skin: Skin) => Written & { readonly views: Scrollers };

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

export const headWithLook = (sheets: readonly Sheet[], skin: Skin): string =>
  sheets
    .map(({ rules, when, isColors }) => sheetHtml(rules, when, isColors))
    .join("")
    .replace("<style", (style) => `${style} ${LOOK}="${lookOf(skin)}"`);

export function findDefaultIn<F>(
  data: WidthSample<F>,
  initial: Values,
  isDark: boolean,
): { readonly visit: VisitSample<F>; readonly skinInfo: ResolvedSkinInfo } {
  const v = data.visits.find((b) => matchesDefault(b.fixed, initial, isDark)) ?? data.visits[0];
  const s =
    v &&
    ((data.skinsByPage.get(v.value.seenPage) ?? []).find((b) =>
      matchesDefault(b.fixed, initial, isDark),
    ) ??
      (data.skinsByPage.get(v.value.seenPage) ?? [])[0]);
  if (!v || !s) {
    throw new Error("Missing default branch");
  }
  return { visit: v.value, skinInfo: s.value };
}

export function buildInlineMap<F>(
  builtWidths: readonly WidthSample<F>[],
  initial: Values,
  unchosenDarkSplits: boolean,
  writeOnce: WriteFn<F>,
): ReadonlyMap<number, InlineWide> {
  const inlineByWide = new Map<number, InlineWide>();
  for (const data of builtWidths) {
    const day = findDefaultIn(data, initial, false);
    const dayWritten = writeOnce(day.visit.filled, day.skinInfo.skin);
    if (unchosenDarkSplits) {
      const night = findDefaultIn(data, initial, true);
      const nightWritten = writeOnce(night.visit.filled, night.skinInfo.skin);
      const merged = mergedInlineSheets(dayWritten.sheets, nightWritten.sheets);
      const darkDiffers =
        nightWritten.body !== dayWritten.body ||
        JSON.stringify(nightWritten.views) !== JSON.stringify(dayWritten.views);
      inlineByWide.set(data.wide, {
        ...{
          head: headWithLook(merged, day.skinInfo.skin),
          body: dayWritten.body,
          views: dayWritten.views,
          ...splitCss(merged),
        },
        darkWindow: darkDiffers
          ? {
              wide: data.wide,
              head: headWithLook(merged, night.skinInfo.skin),
              body: nightWritten.body,
              views: nightWritten.views,
            }
          : undefined,
      });
    } else {
      const head = dayWritten.head.replace(
        "<style",
        (style) => `${style} ${LOOK}="${lookOf(day.skinInfo.skin)}"`,
      );
      inlineByWide.set(data.wide, {
        head,
        body: dayWritten.body,
        views: dayWritten.views,
        ...splitCss(dayWritten.sheets),
      });
    }
  }
  return inlineByWide;
}

export function selectActiveWindows<F>(
  builtWidths: readonly WidthSample<F>[],
  inlineByWide: ReadonlyMap<number, InlineWide>,
  fallbackSkin: Skin,
  writeOnce: WriteFn<F>,
): {
  readonly windows: readonly WrittenChoiceWindow[];
  readonly darkWindows: readonly WrittenChoiceWindow[];
  readonly activeWidths: readonly WidthSample<F>[];
} {
  const windows: WrittenChoiceWindow[] = [];
  const darkWindows: WrittenChoiceWindow[] = [];
  const activeWidths: WidthSample<F>[] = [];
  for (const data of builtWidths) {
    const current = inlineByWide.get(data.wide);
    if (!current) {
      continue;
    }
    const prev = windows.at(-1);
    const prevInline = prev && inlineByWide.get(prev.wide);
    const inlineChanged =
      !prevInline ||
      current.head !== prevInline.head ||
      current.body !== prevInline.body ||
      current.darkWindow?.body !== prevInline.darkWindow?.body;
    const prevData = activeWidths.at(-1);
    const choiceChanged =
      prevData !== undefined &&
      (data.visits.length !== prevData.visits.length ||
        data.visits.some((v, idx) => {
          const pv = prevData.visits[idx];
          if (!pv) {
            return true;
          }
          const sCurr =
            (data.skinsByPage.get(v.value.seenPage) ?? [])[0]?.value.skin ?? fallbackSkin;
          const sPrev =
            (prevData.skinsByPage.get(pv.value.seenPage) ?? [])[0]?.value.skin ?? fallbackSkin;
          return (
            writeOnce(v.value.filled, sCurr).body !== writeOnce(pv.value.filled, sPrev).body ||
            writeOnce(v.value.filled, sCurr).head !== writeOnce(pv.value.filled, sPrev).head
          );
        }));
    if (inlineChanged || choiceChanged) {
      activeWidths.push(data);
      windows.push({
        wide: data.wide,
        head: current.head,
        body: current.body,
        views: current.views,
      });
      if (current.darkWindow) {
        darkWindows.push(current.darkWindow);
      }
    }
  }
  return { windows, darkWindows, activeWidths };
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

interface PerWideLook {
  readonly wide: number;
  readonly info: ResolvedSkinInfo;
  readonly sizeCss: string | undefined;
  readonly colorCss: string | undefined;
}
type LookGroup = {
  readonly fixed: ReadonlyMap<string, unknown>;
  readonly perWide: PerWideLook[];
};

function collectLookGroups<F>(
  activeWidths: readonly WidthSample<F>[],
  inlineByWide: ReadonlyMap<number, InlineWide>,
  initial: Values,
  writeOnce: WriteFn<F>,
): ReadonlyMap<string, LookGroup> {
  const lookMap = new Map<string, LookGroup>();
  const record = (
    fixed: ReadonlyMap<string, unknown>,
    wide: number,
    filled: F,
    info: ResolvedSkinInfo,
    inline: InlineWide,
  ): void => {
    const key = predicateKey(fixed, initial);
    const entry = lookMap.get(key) ?? { fixed, perWide: [] };
    lookMap.set(key, entry);
    if (isUnchosen(fixed, initial)) {
      entry.perWide.push({ wide, info, sizeCss: undefined, colorCss: undefined });
      return;
    }
    const { sizeCss, colorCss } = splitCss(writeOnce(filled, info.skin).sheets);
    entry.perWide.push({
      wide,
      info,
      sizeCss: sizeCss === inline.sizeCss ? undefined : sizeCss,
      colorCss: colorCss === inline.colorCss ? undefined : colorCss,
    });
  };
  const recordVisitSkins = (
    vb: Branch<VisitSample<F>>,
    data: WidthSample<F>,
    inline: InlineWide,
  ): void => {
    for (const sb of data.skinsByPage.get(vb.value.seenPage) ?? []) {
      const merged = mergePredicates(vb.fixed, sb.fixed);
      if (merged) {
        record(merged, data.wide, vb.value.filled, sb.value, inline);
      }
    }
  };
  for (const data of activeWidths) {
    const inline = inlineByWide.get(data.wide);
    const sample = data.visits[0];
    if (!inline || !sample) {
      continue;
    }
    const sampleSkins = data.skinsByPage.get(sample.value.seenPage) ?? [];
    const probeSkin = sampleSkins[0]?.value.skin;
    const baseHead = probeSkin ? writeOnce(sample.value.filled, probeSkin).head : "";
    const visitsAlterCss =
      probeSkin !== undefined &&
      data.visits.slice(1).some((vb) => writeOnce(vb.value.filled, probeSkin).head !== baseHead);
    if (data.skinsByPage.size === 1 && !visitsAlterCss) {
      for (const sb of sampleSkins) {
        record(sb.fixed, data.wide, sample.value.filled, sb.value, inline);
      }
    } else {
      for (const vb of data.visits) {
        recordVisitSkins(vb, data, inline);
      }
    }
  }
  return lookMap;
}

function toLookSheets(perWide: readonly PerWideLook[]): readonly AheadSheet[] {
  return perWide.flatMap((pw) =>
    pw.sizeCss !== undefined || pw.colorCss !== undefined
      ? [
          {
            wide: pw.wide,
            ...(pw.sizeCss !== undefined && { sizeCss: pw.sizeCss }),
            ...(pw.colorCss !== undefined && { colorCss: pw.colorCss }),
          },
        ]
      : [],
  );
}

function groundDeltaOf(
  skin: Skin,
  fixed: ReadonlyMap<string, unknown>,
  initial: Values,
  pageGround: Ground,
): readonly [string, string, Scheme] | undefined {
  if (isUnchosen(fixed, initial)) {
    return undefined;
  }
  const [dayG, nightG] = groundOf(skin);
  const scheme = schemeOf(skin);
  const same = dayG === pageGround[0] && nightG === pageGround[1] && scheme === "light dark";
  return same ? undefined : [dayG, nightG, scheme];
}

function toAheadLook(
  group: LookGroup,
  initial: Values,
  defaultLookAttr: string,
  pageGround: Ground,
  hasStaticPreloads: boolean,
): AheadLook | undefined {
  const first = group.perWide[0];
  if (!first) {
    return undefined;
  }
  const { fixed, perWide } = group;
  const info = first.info;
  const ground = groundDeltaOf(info.skin, fixed, initial, pageGround);
  const lookAttr = lookOf(info.skin);
  const look =
    !matchesDefault(fixed, initial, false) && lookAttr !== defaultLookAttr ? lookAttr : undefined;
  const preloads = !hasStaticPreloads && Boolean(info.lookFile || info.fonts.length > 0);
  const sheets = toLookSheets(perWide);
  if (!ground && !look && !preloads && sheets.length === 0) {
    return undefined;
  }
  return {
    when: serializeWhen(fixed, initial),
    widths: perWide.map((pw) => pw.wide),
    ...(ground && { ground }),
    ...(preloads && info.lookFile !== undefined && { lookFile: info.lookFile }),
    fonts: preloads ? info.fonts : [],
    ...(look && { look }),
    sheets,
  };
}

export function buildAheadLooks<F>(
  activeWidths: readonly WidthSample<F>[],
  inlineByWide: ReadonlyMap<number, InlineWide>,
  initial: Values,
  day0Skin: Skin,
  pageGround: Ground,
  defaultPreloads: StaticPreloads | undefined,
  writeOnce: WriteFn<F>,
): readonly AheadLook[] {
  const groups = collectLookGroups(activeWidths, inlineByWide, initial, writeOnce);
  const defaultLookAttr = lookOf(day0Skin);
  const hasStaticPreloads = defaultPreloads !== undefined;
  return [...groups.values()].flatMap(
    (group) => toAheadLook(group, initial, defaultLookAttr, pageGround, hasStaticPreloads) ?? [],
  );
}

interface BodyGroup {
  readonly fixed: ReadonlyMap<string, unknown>;
  title: string | undefined;
  readonly perWide: { readonly wide: number; readonly body: string; readonly views: Scrollers }[];
}

function collectBodyGroups<F>(
  activeWidths: readonly WidthSample<F>[],
  initial: Values,
  defaultTitle: string | undefined,
  day0Skin: Skin,
  writeOnce: WriteFn<F>,
): ReadonlyMap<string, BodyGroup> {
  const bodyMap = new Map<string, BodyGroup>();
  const record = (
    fixed: ReadonlyMap<string, unknown>,
    wide: number,
    title: string | undefined,
    body: string,
    views: Scrollers,
  ): void => {
    const key = predicateKey(fixed, initial);
    const entry = bodyMap.get(key) ?? { fixed, title: undefined, perWide: [] };
    bodyMap.set(key, entry);
    if (title !== undefined && title !== defaultTitle) {
      entry.title = title;
    }
    entry.perWide.push({ wide, body, views });
  };
  const recordForVisit = (vb: Branch<VisitSample<F>>, data: WidthSample<F>): void => {
    const skinBranches = data.skinsByPage.get(vb.value.seenPage) ?? [];
    const baseSkin = skinBranches[0]?.value.skin ?? day0Skin;
    const baseWritten = writeOnce(vb.value.filled, baseSkin);
    const alters = skinBranches
      .slice(1)
      .some((sb) => writeOnce(vb.value.filled, sb.value.skin).body !== baseWritten.body);
    if (alters) {
      for (const sb of skinBranches) {
        const merged = mergePredicates(vb.fixed, sb.fixed);
        if (merged) {
          const written = writeOnce(vb.value.filled, sb.value.skin);
          record(merged, data.wide, vb.value.title, written.body, written.views);
        }
      }
      return;
    }
    record(vb.fixed, data.wide, vb.value.title, baseWritten.body, baseWritten.views);
  };
  for (const data of activeWidths) {
    for (const vb of data.visits) {
      recordForVisit(vb, data);
    }
  }
  return bodyMap;
}

function toBodyWindows(
  perWide: readonly { readonly wide: number; readonly body: string; readonly views: Scrollers }[],
  inlineByWide: ReadonlyMap<number, InlineWide>,
  title: string | undefined,
): readonly AheadBodyWindow[] {
  return perWide.flatMap((pw) => {
    const inline = inlineByWide.get(pw.wide);
    const differs =
      inline !== undefined &&
      (pw.body !== inline.body || JSON.stringify(pw.views) !== JSON.stringify(inline.views));
    return differs
      ? [{ wide: pw.wide, ...(title !== undefined && { title }), body: pw.body, views: pw.views }]
      : [];
  });
}

export function buildAheadBodies<F>(
  activeWidths: readonly WidthSample<F>[],
  inlineByWide: ReadonlyMap<number, InlineWide>,
  initial: Values,
  defaultTitle: string | undefined,
  day0Skin: Skin,
  hasDarkWindows: boolean,
  writeOnce: WriteFn<F>,
): readonly AheadBody[] {
  const groups = collectBodyGroups(activeWidths, initial, defaultTitle, day0Skin, writeOnce);
  const out: AheadBody[] = [];
  for (const { fixed, title, perWide } of groups.values()) {
    if (matchesDefault(fixed, initial, false)) {
      continue;
    }
    const widths = perWide.map((pw) => pw.wide);
    if (isUnchosen(fixed, initial) && fixed.get(HERE_KEY) === true) {
      if (hasDarkWindows || title !== undefined) {
        out.push({
          when: serializeWhen(fixed, initial),
          widths,
          ...(title !== undefined && { title }),
          ...(hasDarkWindows && { dark: true }),
          windows: [],
        });
      }
      continue;
    }
    const windows = toBodyWindows(perWide, inlineByWide, title);
    if (windows.length > 0 || title !== undefined) {
      out.push({
        when: serializeWhen(fixed, initial),
        widths,
        ...(title !== undefined && { title }),
        windows,
      });
    }
  }
  return out;
}
