// Test app for browser/clamp.spec.ts: line-clamped title, text, button, link, container shrinking,
// RTL, marked runs, shared rest boxes, row.wraps, low table rows, live resize, tooltips, and
// 500-case cross-ruler truncation checks.
import { linesOf as boardLinesOf } from "#board/letters";
import { readLines } from "#web/ruler";
import {
  bold,
  button,
  code,
  column,
  drawing,
  each,
  fill,
  type Filled,
  link,
  row,
  screen,
  table,
  text,
  title,
  words,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, larger, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { bringAll } from "./bring-all";

bringAll();

const ClampDemo = drawing({
  Home: screen({
    Bar: row.high(64)({
      Menu: button.row({
        Label: text("Chats and more chats").example.lines(1),
        Icon: text("⌄"),
      }),
      Title: title("Weekend trip to the lighthouse").example.rest.lines(1),
      Side: button("Settings"),
    }),
    Dual: row({
      First: text("Weekend trip to the lighthouse on the rocky coast").example.lines(1),
      Mid: button("Go"),
      Second: button("Milk, eggs, bread, coffee, butter").example.lines(1),
      More: link("Read the whole story at the harbor").example.lines(1),
    }),
    Body: text(
      "Milk, eggs, bread, coffee, tea, sugar, butter, salt, flour, oats, honey",
    ).example.linesUpTo(3),
    ShortRow: row({
      Short: text("Hi").example.linesUpTo(3),
      PlainCode: title.lines(1),
    }),
    MarkedRow: row({
      MarkedBold: text.lines(1).wide(140),
      MarkedOne: text.lines(1).rest,
    }),
    Marked: text.linesUpTo(2),
    Shared: row({
      Left: button("First shared label that overflows its half").example.rest.lines(1),
      Right: button(
        "Second shared label that overflows two lines in its half",
      ).example.rest.linesUpTo(2),
    }),
    Wrapped: row.wraps({
      LongTag: button("A very long tag name that exceeds the container width easily").example.lines(
        1,
      ),
      Ok: button("Ok"),
    }),
    Grid: table({
      Head: row.high(40)({
        ColName: title("Name").lines(1),
        ColWhen: title("When"),
      }),
      Item: row.high(40).many({
        ItemName: text.lines(1),
        ItemWhen: text,
      }),
    }),
    Filler: column.rest({}),
    Bottom: button("A long button label standing at the bottom edge of the screen").example.lines(
      1,
    ),
  }),
});

export interface ClampState {
  readonly menu: string;
  readonly title: string;
  readonly first: string;
  readonly second: string;
  readonly more: string;
  readonly body: string;
  readonly short: string;
  readonly marked: readonly [string, string, string, string];
  readonly items: readonly { readonly id: string; readonly name: string; readonly when: string }[];
  readonly bottom: string;
}

const DEFAULT_STATE: ClampState = {
  menu: "Chats and more chats",
  title: "Weekend trip to the lighthouse on the rocky northern coast",
  first: "Weekend trip to the lighthouse on the rocky coast",
  second: "Milk, eggs, bread, coffee, butter",
  more: "Read the whole story at the harbor",
  body: "Milk, eggs, bread, coffee, tea, sugar, butter, salt, flour, oats, honey, jam, apples, pears, plums, berries, cheese, yogurt, lemons, oranges, spinach, carrots, tomatoes, onions",
  short: "Hi",
  marked: ["Hello ", "bold words", " and ", "code_snippet"],
  items: [
    { id: "1", name: "Weekend trip to the lighthouse across the bay", when: "Jan 2" },
    { id: "2", name: "Short", when: "Jan 3" },
  ],
  bottom: "A long button label standing at the bottom edge of the screen so the hint flips above",
};

let state: ClampState = DEFAULT_STATE;
let playing: Playing | undefined;
let by = 1;
const root = document.getElementById("app") as HTMLElement;
const skin = withoutNames(bones);

const noop = (): void => undefined;
const isWellFormed = (s: string): boolean =>
  !/[\uD800-\uDFFF]/.test(s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ""));

const filledOf = (now: ClampState): Filled =>
  fill(ClampDemo, "Home", {
    Menu: { says: "Menu", onPress: noop },
    Label: now.menu,
    Title: now.title,
    Side: noop,
    First: now.first,
    Mid: noop,
    Second: { says: now.second, onPress: noop },
    More: { says: now.more, to: "#more" },
    Body: now.body,
    Short: now.short,
    PlainCode: words("Tag ", code("v1.0")),
    MarkedBold: words("Hi ", bold("bold words overflowing past the edge"), " end"),
    MarkedOne: words("See ", code("code_snippet_long"), " trailing words"),
    Marked: words(
      now.marked[0],
      bold(now.marked[1]),
      now.marked[2],
      code(now.marked[3]),
      " and ",
      link("a link at the end of the clamped text", "#end"),
      " with extra trailing words",
    ),
    Left: { says: "First shared label that overflows its half", onPress: noop },
    Right: {
      says: "Second shared label that overflows two lines in its half with extra words",
      onPress: noop,
    },
    LongTag: {
      says: "A very long tag name that exceeds the container width easily",
      onPress: noop,
    },
    Ok: noop,
    Item: each(now.items, (item) => ({ ItemName: item.name, ItemWhen: item.when })),
    Bottom: { says: now.bottom, onPress: noop },
  });

function mount(isPlain = root.hasAttribute("data-plain")): void {
  playing?.close();
  for (const sheet of document.querySelectorAll("style[data-qd]")) {
    sheet.remove();
  }
  root.replaceChildren();
  playing = play(root, filledOf(state), { skin: by === 1 ? skin : larger(skin, by), isPlain });
}

mount();

const ButtonTable = drawing({
  Home: screen({
    Grid: table({
      Head: row({
        ColBtn: button("Superlongbuttonlabel").lines(1),
        ColNext: text("Next"),
      }),
      Item: row.many({
        Btn: button("Anotherlonglabel").lines(1),
        Next: text("Val"),
      }),
    }),
  }),
});

const RowListTable = drawing({
  Home: screen({
    Grid: table({
      Head: row.high(48)({
        Tags: text.lines(1).many,
        End: text("End"),
      }),
      Item: row.high(48).many({
        RowTags: text.lines(1).many,
        RowEnd: text,
      }),
    }),
  }),
});

const LowClampTable = drawing({
  Home: screen({
    Grid: table({
      Row: row.high(38)({
        Fit: text("First line and second line words here").linesUpTo(2),
        Tall: text("Three lines do not fit inside this low row").linesUpTo(3),
      }),
    }),
  }),
});

function tableCase(kind: "button" | "rowlist" | "lowclamp"): readonly [Filled, Skin] {
  if (kind === "button") {
    return [
      fill(ButtonTable, "Home", {
        ColBtn: noop,
        Item: each(["1"], () => ({ Btn: noop })),
      }),
      skin,
    ];
  }
  if (kind === "rowlist") {
    return [
      fill(RowListTable, "Home", {
        Tags: each(["a", "b"], (k) => `Very long dynamic column ${k} overflowing its track`),
        Item: each(["1"], () => ({
          RowTags: each(["a", "b"], (k) => `Row dynamic cell ${k} with long words overflowing`),
          RowEnd: "Ok",
        })),
      }),
      skin,
    ];
  }
  const compactSkin: Skin = {
    ...skin,
    kinds: {
      ...skin.kinds,
      row: { pad: 5, gap: 8 },
      text: { words: { size: 12, line: 16 } },
    },
  };
  return [fill(LowClampTable, "Home", {}), compactSkin];
}

let tablePage: readonly [Filled, Skin] | undefined;

export interface ClampApp {
  readonly update: (patch: Partial<ClampState>) => void;
  readonly setPlain: (plain: boolean) => void;
  readonly setSize: (wide: number, high: number) => void;
  readonly setLarger: (scale: number) => void;
  readonly setZoom: (scale: number) => void;
  readonly writeTable: (kind: "button" | "rowlist" | "lowclamp", wide: number) => void;
  readonly hydrateTable: () => void;
  readonly checkRandom: (count: number) => {
    readonly checked: number;
    readonly badSurrogates: number;
    readonly lineOverflows: number;
    readonly clipMismatches: number;
    readonly worstSample: string;
  };
}

const SAMPLES = [
  "Weekend trip to the lighthouse on the rocky northern coast",
  "Milk, eggs, bread, coffee, tea, sugar, butter, salt, flour, oats",
  "First line here\nSecond line here\nThird line here\nFourth line here",
  "Supercalifragilisticexpialidocious and another verylongwordwithoutspaces",
  "رحلة نهاية الأسبوع إلى المنارة البعيدة على الساحل الصخري الشمالي",
  "مرحبا 123 بالعالم الجميل اليوم وغدا",
  "雨がやんだら、猫が「戻る」。港の灯台まで歩く長い道のり",
  "Flags 🏳️‍🌈 and family 👨‍👩‍👧‍👦 and waves 🌊🌊🌊 across the sea",
  "Short",
  "Hello   three   spaces   and   more   words",
];

function checkOne(
  host: HTMLElement,
  wideOf: (s: string) => number,
  sample: string,
  clamp: number,
  width: number,
): readonly [badSurrogates: number, lineOverflows: number, clipMismatches: number, note: string] {
  const outer = document.createElement("div");
  outer.dir = /[\u0590-\u08ff]/.test(sample) ? "rtl" : "ltr";
  outer.style.cssText = `width:${width}px;display:flex;align-items:center;font:400 15px/22px system-ui,sans-serif`;
  const inner = document.createElement("span");
  inner.className = "in";
  inner.style.cssText =
    `flex:1 1 auto;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${clamp};overflow:hidden;` +
    (clamp === 1
      ? "white-space:pre;text-overflow:ellipsis"
      : "white-space:pre-wrap;overflow-wrap:anywhere");
  inner.textContent = sample;
  outer.append(inner);
  host.replaceChildren(outer);
  const web = readLines(outer, 1, [0, Number.POSITIVE_INFINITY], clamp);
  const board = boardLinesOf(sample, wideOf, width, clamp);
  const overflow = web.lines.length > clamp || board.length > clamp ? 1 : 0;
  const bad = [...web.lines, ...board].filter(
    (l) => !isWellFormed(sample.slice(l.from, l.to)),
  ).length;
  const domClipped =
    inner.scrollWidth > inner.clientWidth + 0.5 || inner.scrollHeight > inner.clientHeight + 0.5;
  const mismatch = domClipped === (web.isClipped === true) ? 0 : 1;
  const note =
    overflow || bad || mismatch
      ? `c=${clamp} w=${width} dom=${domClipped} web=${web.isClipped} text=${sample.slice(0, 20)}`
      : "";
  return [bad, overflow, mismatch, note];
}
const clampApp: ClampApp = {
  update(patch) {
    state = { ...state, ...patch };
    playing?.show(filledOf(state));
  },
  setPlain(plain) {
    playing?.setPlain(plain);
  },
  setSize(wide, high) {
    root.style.width = `${wide}px`;
    root.style.height = `${high}px`;
  },
  setLarger(scale) {
    by = scale;
    mount(false);
  },
  setZoom(scale) {
    root.style.transformOrigin = "0 0";
    root.style.transform = scale === 1 ? "" : `scale(${scale})`;
    mount(false);
  },
  writeTable(kind, wide) {
    playing?.close();
    playing = undefined;
    for (const sheet of document.querySelectorAll("style[data-qd]")) {
      sheet.remove();
    }
    root.style.transform = "";
    root.style.width = `${wide}px`;
    root.style.height = "300px";
    tablePage = tableCase(kind);
    const { head, body } = write(tablePage[0], tablePage[1]);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  hydrateTable() {
    if (!tablePage) return;
    playing = play(root, tablePage[0], { skin: tablePage[1], isPlain: true });
  },
  checkRandom(count) {
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;font:400 15px/22px system-ui,sans-serif";
    document.body.append(host);
    const canvas = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    canvas.font = "400 15px system-ui, sans-serif";
    const wideOf = (s: string): number => canvas.measureText(s).width;
    let seed = 42;
    const next = (): number => (seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000;
    let [badSurrogates, lineOverflows, clipMismatches, worstSample] = [0, 0, 0, ""];
    for (let i = 0; i < count; i++) {
      const sample = SAMPLES[i % SAMPLES.length] as string;
      const [bad, over, mis, note] = checkOne(
        host,
        wideOf,
        sample,
        (i % 3) + 1,
        Math.round(45 + next() * 260),
      );
      [badSurrogates, lineOverflows, clipMismatches] = [
        badSurrogates + bad,
        lineOverflows + over,
        clipMismatches + mis,
      ];
      worstSample ||= note;
    }
    host.remove();
    return { checked: count, badSurrogates, lineOverflows, clipMismatches, worstSample };
  },
};

(window as unknown as { clampApp: ClampApp }).clampApp = clampApp;
