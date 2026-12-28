// Deterministic 7-language sample sheet, Latin/Chinese HTML-comparison sheet, 5,000-box /
// 60,000-letter zooming board, and `drawPart` board page for testing `#web/letters`.
import { type BoardRuler, newRuler } from "@fitzzero/quickdraw-ui/board";
import { readText } from "@fitzzero/quickdraw-ui/bones";
import {
  type Cell,
  drawPart,
  layOut,
  newDrawn,
  newPart,
  type Part,
  type Pen,
  prepare,
  Shapes,
  take,
} from "@fitzzero/quickdraw-ui/engine";
import {
  bones,
  type Color,
  inDark,
  inLight,
  type Letters as FontLetters,
  type Skin,
} from "@fitzzero/quickdraw-ui/skin";
import type { Letters } from "@fitzzero/quickdraw-ui/web/letters";
import { inContext } from "#web/context";
import type { Spot, Words } from "#web/pictures";

export const cssColor = (color: Color): string => `#${color.toString(16).padStart(8, "0")}`;

export type Lang = "en" | "de" | "zh" | "ja" | "ar" | "hi" | "emoji";

export interface TextWriter {
  oldest: number;
  readonly next: number;
  readonly gone: number;
  readonly wideOf: (words: string, letters: FontLetters) => number;
  readonly put: (line: Words, spot: Spot, shapes: Shapes) => void;
}

export interface SheetLine {
  readonly words: string;
  readonly lang: Lang;
  readonly letters: FontLetters;
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly ink: Color;
  readonly isRtl: boolean;
}

export interface SheetScene {
  readonly kind: "sheet";
  readonly ground: Color;
  readonly shapes: Shapes;
  readonly lines: readonly SheetLine[];
  readonly width: number;
  readonly height: number;
}

export interface BoardScene {
  readonly kind: "board";
  readonly ground: Color;
  readonly shapes: Shapes;
  readonly width: number;
  readonly height: number;
  readonly focusX: number;
  readonly focusY: number;
}

export interface PartScene {
  readonly kind: "part";
  readonly ground: Color;
  readonly shapes: Shapes;
  readonly width: number;
  readonly height: number;
}

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const isRtl = (text: string): boolean => RTL.test(text);

export const SHEET_SAMPLES: readonly [
  text: string,
  lang: Lang,
  weight: number,
  size: number,
  line: number,
][] = [
  ["Yes, we waffle at 11:45. AVATAR To Vo", "en", 450, 13, 24],
  ["Tomorrow: fluffy office, 24 affine fjords", "en", 700, 13, 24],
  ["Übergrößenträger für Straßenbahnhaltestellen", "de", 450, 13, 24],
  ["明天早上八点在旧码头集合，请带上雨衣", "zh", 450, 13, 24],
  ["雨がやんだら、屋根の上の「猫」が戻る。", "ja", 450, 13, 24],
  ["ساعة المكتبة متقدمة 7 دقائق (تقريبًا).", "ar", 450, 13, 24],
  ["पुस्तकालय की घड़ी 7 मिनट आगे चलती है", "hi", 450, 13, 24],
  ["Harvest 🍎🍇 at nine 👩‍🚀 👨‍👩‍👧‍👦 🇯🇵 ❤️ ✅", "emoji", 450, 13, 24],
  ["small print, still has to be readable 0123", "en", 450, 11, 20],
  ["Wave Type Quay", "en", 600, 24, 36],
];

export const LATIN_CHINESE_SAMPLES = SHEET_SAMPLES.filter(
  ([, lang]) => lang === "en" || lang === "de" || lang === "zh",
);

const DARK_INKS: readonly Color[] = [0xefeae0ff, 0xcfc2f0ff, 0x9ce0e9ff, 0xa8e0c0ff, 0xf8d580ff];
const LIGHT_INKS: readonly Color[] = [0x1a1a22ff, 0x3b5bdbff];
const FILLS: readonly Color[] = [0x8b76c926, 0x6ecfdb1f, 0x4fbf6726, 0xf5c35420, 0x6b638020];
const EDGES: readonly Color[] = [0x8b76c9ff, 0x6ecfdbff, 0x4fbf67ff, 0xd9ab45ff, 0x6b6380ff];

export function buildSheet(
  writer: TextWriter,
  fontFamily: string,
  isLight: boolean,
  width = 360,
  samples: readonly (readonly [string, Lang, number, number, number])[] = SHEET_SAMPLES,
): SheetScene {
  const shapes = new Shapes(32);
  const lines: SheetLine[] = [];
  let y = 10;
  for (const [idx, [words, lang, weight, size, line]] of samples.entries()) {
    const font: FontLetters = { font: fontFamily, size, weight, line };
    const wide = writer.wideOf(words, font);
    const rtl = isRtl(words);
    const x = rtl ? Math.round(width - 10 - wide) : 10;
    const ink = isLight
      ? (LIGHT_INKS[idx % 3 === 2 ? 1 : 0] as Color)
      : (DARK_INKS[idx % 5 === 4 ? 2 : 0] as Color);
    writer.put({ words, letters: font, ink, isRtl: rtl }, { x, y, place: 0 }, shapes);
    lines.push({ words, lang, letters: font, x, y, wide, ink, isRtl: rtl });
    y += line + 4;
  }
  return {
    kind: "sheet",
    ground: isLight ? 0xffffffff : 0x101116ff,
    shapes,
    lines,
    width,
    height: y + 10,
  };
}

export function renderSheetDom(host: HTMLElement, scene: SheetScene): void {
  host.textContent = "";
  const fragment = document.createDocumentFragment();
  for (const line of scene.lines) {
    const el = document.createElement("div");
    el.dir = line.isRtl ? "rtl" : "ltr";
    const { weight, size, line: lineHeight, font } = line.letters;
    el.style.cssText = `position:absolute;left:${line.x}px;top:${line.y}px;white-space:pre;font:${weight} ${size}px/${lineHeight}px ${font};color:${cssColor(line.ink)};width:max-content`;
    el.textContent = line.words;
    fragment.append(el);
  }
  host.append(fragment);
}

export function buildPartScene(letters: Letters, isLight: boolean): PartScene {
  const skin = isLight ? inLight(bones) : inDark(bones);
  const parsed = readText(
    [
      "BoardCard: screen",
      "  Head: row",
      '    Title: title "ferry 11:45 => Wavecrest"',
      '    Action: button "Launch 🚀"',
      "  Search: field",
      '  Note: text "Tomorrow: fluffy office, 24 affine fjords and Übergrößenträger."',
      '  Arabic: text "ساعة المكتبة متقدمة 7 دقائق (تقريبًا)."',
      '  Hindi: text "पुस्तकालय की घड़ी 7 मिनट आगे चलती है"',
      "  Canvas: 300x76",
    ].join("\n"),
  );
  const page = prepare(parsed.tree, "BoardCard", skin, null);
  const part = newPart(page);
  take(part, {});
  const ruler = newRuler((text, font) => letters.wideOf(text, font));
  const [width, height] = [380, 360];
  layOut(part, ruler, { wide: width, high: height });
  const pen = demoPen(ruler, letters, skin);
  const drawn = newDrawn();
  drawPart(part, skin.paper, pen, drawn, -1);
  return { kind: "part", ground: skin.paper.ground, shapes: drawn.shapes, width, height };
}

function demoPen(ruler: BoardRuler, writer: TextWriter, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const writeCell = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { at, look, box, place } = cell;
    if (box.kind === "picture" || box.kind === "model") {
      return;
    }
    const [x = 0, y = 0, wide = 0, high = 0] = [part.x[at], part.y[at], part.w[at], part.h[at]];
    const { padX, padY, lead, middle, words: font } = look;
    if (box.kind === "field") {
      const spot = { x: x + padX, y: y + (high - font.line) / 2, place, room: wide - padX * 2 };
      writer.put({ words: box.name, letters: font, ink: skin.paper.hint }, spot, shapes);
      return;
    }
    const text = part.words[at] ?? "";
    if (text === "") {
      return;
    }
    const lines = ruler.linesOf(part, at);
    const top = y + padY + Math.max(0, high - padY * 2 - lines.length * font.line) / 2;
    const rtl = isRtl(text);
    const room = Math.max(0, wide - padX * 2 - lead);
    for (const [k, ln] of lines.entries()) {
      const dx = middle ? (room - ln.wide) / 2 : rtl ? Math.max(0, room - ln.wide) : 0;
      const said = inContext(text, ln.from, ln.to, rtl);
      const spot = { x: x + padX + lead + dx, y: top + k * font.line, place };
      writer.put({ words: said, letters: font, ink, isRtl: rtl }, spot, shapes);
    }
  };
  return {
    begin: () => {
      writer.oldest = writer.next;
    },
    oldest: () => writer.oldest,
    gone: () => writer.gone,
    write: writeCell,
    name: (part, cell, shapes) => {
      const [x = 0, y = 0] = [part.x[cell.at], part.y[cell.at]];
      const wide = writer.wideOf(cell.box.name, names) + 6;
      const patch = { x: x + 8, y: y - names.line / 2, wide, high: names.line };
      shapes.box(patch, { place: cell.place, fill: cell.look.fill, round: 3 });
      writer.put(
        { words: cell.box.name, letters: names, ink: skin.paper.names },
        { x: patch.x + 3, y: patch.y, place: cell.place },
        shapes,
      );
    },
  };
}

const CORPUS: Readonly<Record<Lang, readonly string[]>> = {
  en: [
    "The ferry to Wavecrest leaves at 7:45, so pack the lanterns tonight.",
    "We tried a warmer varnish on the oak table and it dried in half the time.",
    "Avery wants the quarterly figures before Tuesday, not after.",
    "Could somebody water the ferns while I'm away? The key is under the blue pot.",
    "The old lighthouse keeper keeps seventeen clocks, all of them wrong.",
    "If the kiln cracks again, we switch to the smaller batch and glaze by hand.",
    "I counted 214 crates in the warehouse, but the list says 209.",
    "Keep the copper wire, throw away the brackets, ask Fay about the hinges.",
    "Fewer meetings, longer walks: that was the entire plan for autumn.",
    "Nobody waters the cactus, and it has never looked better.",
  ],
  de: [
    "Die Straßenbahnhaltestelle am Großmarkt wird bis Freitag verlegt.",
    "Der Kostenvoranschlag für die Dachrinnenreinigung ist überraschend niedrig.",
    "Das Streichquartett probt im Heizungskeller, weil es dort so schön hallt.",
    "Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich.",
    "Die Lieferung verzögert sich, weil die Fähre auf Ebbe wartet.",
    "Ohne Zwischenüberschriften liest das kein Mensch.",
  ],
  zh: [
    "明天早上八点在旧码头集合，请带上雨衣和手电筒。",
    "仓库里的茶叶已经分成三批，最香的留给老顾客。",
    "新来的木匠话不多，但是做的椅子非常结实。",
    "图书馆的钟快了七分钟，大家都已经习惯了。",
    "雨停以后，屋顶上的猫又回到原来的位置。",
  ],
  ja: [
    "あしたの朝、古い灯台の前で待ち合わせましょう。",
    "雨がやんだら、屋根の上の猫がまた同じ場所に戻ってきた。",
    "「静かに」と書いてある部屋で、時計だけが大きな音を立てている。",
    "カーテンを麻に替えたら、部屋がぱっと明るくなった。",
    "木工のワークショップでは、小さな椅子を一人で作れます。",
  ],
  ar: [
    "سنلتقي غدًا صباحًا أمام المنارة القديمة، أحضروا معكم مصباحًا.",
    "راجعوا الأرقام في الصفحة الثالثة، المجموع لا يبدو صحيحًا.",
    "ساعة المكتبة متقدمة 7 دقائق، وقد اعتاد الناس عليها.",
    "النجار قليل الكلام، لكن كراسيه متينة وجميلة.",
  ],
  hi: [
    "कल सुबह पुराने घाट पर मिलते हैं, छाता और टॉर्च साथ लाना।",
    "तीसरे पन्ने के आँकड़े फिर से जाँच लीजिए, जोड़ ठीक नहीं लगता।",
    "पुस्तकालय की घड़ी 7 मिनट आगे चलती है, सबको आदत हो गई है।",
    "बढ़ई कम बोलता है, लेकिन उसकी कुर्सियाँ बहुत मज़बूत हैं।",
  ],
  emoji: [
    "The kiln is ready 🎉🎉 bring the glazes 🏺",
    "👩‍🚀 lands at noon, 👨‍👩‍👧‍👦 waits at the gate",
    "Flags for the stand: 🇯🇵 🇧🇷 🇿🇦 🇳🇴 are packed ✅",
    "Fresh bread 🥖 and strong coffee ☕ at nine",
    "Good night 🌙✨ see you at the lighthouse",
  ],
};

const VERBS = "Move Paint Check Order Fold Weigh Water Label Repair Sort Measure Carry".split(" ");
const NOUNS =
  "lanterns|staircase|ferry tickets|archive boxes|copper wire|oak table|harbour map|kiln shelf|wind gauge|orchard gate|coffee roaster|rain barrel|clock tower|river path".split(
    "|",
  );
const MIX: readonly Lang[] = ["en", "en", "en", "en", "de", "de", "zh", "ja", "ar", "hi", "emoji"];

const CELL_W = 176;
const CELL_H = 136;
const BLOCK_COLS = 5;
const BLOCK_ROWS = 4;
const GRID_COLS = 20;
const GRID_ROWS = 14;

interface BoardBuildCtx {
  readonly rand: () => number;
  readonly letters: Letters;
  readonly shapes: Shapes;
  readonly isLight: boolean;
  readonly headFont: FontLetters;
  readonly bodyFont: FontLetters;
  readonly labelFont: FontLetters;
  readonly bodyInk: Color;
  readonly hasLabel: Uint8Array;
  smallIdx: number;
  focusX: number;
  focusY: number;
  focusDist: number;
}

function mulberry(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const pick = <T>(rand: () => number, items: readonly T[]): T =>
  items[Math.floor(rand() * items.length)] as T;

export function buildBoard5000(letters: Letters, fontFamily: string, isLight: boolean): BoardScene {
  const rand = mulberry(7);
  const totalBlocks = GRID_COLS * GRID_ROWS;
  const noteBlocks = new Set<number>();
  while (noteBlocks.size < 200) {
    noteBlocks.add(Math.floor(rand() * totalBlocks));
  }
  const smallCount = totalBlocks * BLOCK_COLS * BLOCK_ROWS - 200 * 4;
  const hasLabel = new Uint8Array(smallCount);
  for (let i = 0; i < 2000; i++) {
    let idx = Math.floor(rand() * smallCount);
    while (hasLabel[idx] === 1) {
      idx = (idx + 1) % smallCount;
    }
    hasLabel[idx] = 1;
  }

  const width = GRID_COLS * BLOCK_COLS * CELL_W;
  const height = GRID_ROWS * BLOCK_ROWS * CELL_H;
  const ctx: BoardBuildCtx = {
    rand,
    letters,
    shapes: new Shapes(8192),
    isLight,
    headFont: { font: fontFamily, size: 17, weight: 700, line: 22 },
    bodyFont: { font: fontFamily, size: 13, weight: 450, line: 19 },
    labelFont: { font: fontFamily, size: 15, weight: 600, line: 20 },
    bodyInk: isLight ? 0x1a1a22ff : 0xefeae0ff,
    hasLabel,
    smallIdx: 0,
    focusX: width / 2,
    focusY: height / 2,
    focusDist: 1e9,
  };

  for (let by = 0; by < GRID_ROWS; by++) {
    for (let bx = 0; bx < GRID_COLS; bx++) {
      emitBlock(ctx, bx, by, noteBlocks.has(by * GRID_COLS + bx));
    }
  }
  return {
    kind: "board",
    ground: isLight ? 0xf7f6f2ff : 0x101116ff,
    shapes: ctx.shapes,
    width,
    height,
    focusX: ctx.focusX,
    focusY: ctx.focusY,
  };
}

function emitBlock(ctx: BoardBuildCtx, bx: number, by: number, hasNote: boolean): void {
  const { rand } = ctx;
  const originX = bx * BLOCK_COLS * CELL_W;
  const originY = by * BLOCK_ROWS * CELL_H;
  const [noteX, noteY] = [Math.floor(rand() * 4), Math.floor(rand() * 3)];

  for (let cy = 0; cy < BLOCK_ROWS; cy++) {
    for (let cx = 0; cx < BLOCK_COLS; cx++) {
      const inNote = hasNote && cx >= noteX && cx < noteX + 2 && cy >= noteY && cy < noteY + 2;
      if (inNote && (cx !== noteX || cy !== noteY)) {
        continue;
      }
      const x = originX + cx * CELL_W + 14 + Math.floor(rand() * 8);
      const y = originY + cy * CELL_H + 14 + Math.floor(rand() * 8);
      const colorIdx = Math.floor(rand() * 5);
      if (inNote) {
        emitNoteCard(ctx, x, y, colorIdx);
      } else {
        emitLabelCard(ctx, x, y, colorIdx);
      }
    }
  }
}

function emitNoteCard(ctx: BoardBuildCtx, x: number, y: number, colorIdx: number): void {
  const { rand, letters, shapes, isLight, headFont, bodyFont, bodyInk } = ctx;
  const [w, h] = [320, 240];
  const fill = FILLS[colorIdx] as Color;
  const edge = EDGES[colorIdx] as Color;
  const accent = isLight ? edge : (DARK_INKS[colorIdx] as Color);
  shapes.box({ x, y, wide: w, high: h }, { place: 0, fill, edge, line: 1, round: 10 });

  const lang = pick(rand, MIX);
  const sep = lang === "zh" || lang === "ja" ? "" : " ";
  const paragraph = Array.from({ length: 4 }, () => pick(rand, CORPUS[lang])).join(sep);
  const title = wrapLines(letters, paragraph, headFont, w - 28)[0];
  if (title) {
    const tx = isRtl(title.text) ? x + w - 14 - title.wide : x + 14;
    letters.put(
      { words: title.text, letters: headFont, ink: accent },
      { x: tx, y: y + 12, place: 0 },
      shapes,
    );
  }

  const targetX = 8 * BLOCK_COLS * CELL_W;
  const targetY = 7 * BLOCK_ROWS * CELL_H;
  const bodyLines = wrapLines(letters, paragraph, bodyFont, w - 28).slice(0, 10);
  for (const [k, ln] of bodyLines.entries()) {
    const lx = isRtl(ln.text) ? x + w - 14 - ln.wide : x + 14;
    const ly = y + 38 + k * 19;
    letters.put(
      { words: ln.text, letters: bodyFont, ink: bodyInk },
      { x: lx, y: ly, place: 0 },
      shapes,
    );
    const dist = Math.hypot(lx - targetX, ly - targetY);
    if (lang === "en" && dist < ctx.focusDist) {
      ctx.focusDist = dist;
      ctx.focusX = lx + 90;
      ctx.focusY = ly + 10;
    }
  }
}

function emitLabelCard(ctx: BoardBuildCtx, x: number, y: number, colorIdx: number): void {
  const { rand, letters, shapes, isLight, labelFont, hasLabel } = ctx;
  const [w, h] = [144, 100];
  const fill = FILLS[colorIdx] as Color;
  const edge = EDGES[colorIdx] as Color;
  const accent = isLight ? edge : (DARK_INKS[colorIdx] as Color);
  shapes.box({ x, y, wide: w, high: h }, { place: 0, fill, edge, line: 1, round: 10 });

  if (hasLabel[ctx.smallIdx++] !== 1) {
    return;
  }
  const lang = pick(rand, MIX);
  const suffix = rand() < 0.45 ? ` ${Math.floor(rand() * 240 + 2)}` : "";
  const raw =
    lang === "en"
      ? `${pick(rand, VERBS)} ${pick(rand, NOUNS)}${suffix}`
      : `${pick(rand, CORPUS[lang]).slice(0, 14)}${suffix}`;
  const wrapped = wrapLines(letters, raw, labelFont, w - 16).slice(0, 4);
  const topY = y + (h - wrapped.length * 20) / 2;
  for (const [k, ln] of wrapped.entries()) {
    letters.put(
      { words: ln.text, letters: labelFont, ink: accent },
      { x: x + (w - ln.wide) / 2, y: topY + k * 20, place: 0 },
      shapes,
    );
  }
}

function wrapLines(
  letters: Letters,
  text: string,
  font: FontLetters,
  maxWide: number,
): readonly { text: string; wide: number }[] {
  const tokens = text.match(/[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]|[^\s]+|\s+/g) ?? [];
  const spaceW = letters.wideOf(" ", font);
  const out: { text: string; wide: number }[] = [];
  let current = "";
  let currentW = 0;
  let pendingSpace = "";
  let pendingW = 0;

  for (const tok of tokens) {
    if (/^\s+$/.test(tok)) {
      if (current !== "") {
        pendingSpace = " ";
        pendingW = spaceW;
      }
      continue;
    }
    const w = letters.wideOf(tok, font);
    if (current !== "" && currentW + pendingW + w > maxWide) {
      out.push({ text: current, wide: currentW });
      current = tok;
      currentW = w;
    } else if (current === "") {
      current = tok;
      currentW = w;
    } else {
      current += pendingSpace + tok;
      currentW += pendingW + w;
    }
    pendingSpace = "";
    pendingW = 0;
  }
  if (current !== "") {
    out.push({ text: current, wide: currentW });
  }
  return out;
}
