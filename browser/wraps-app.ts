// Test app for browser/wraps.spec.ts: uniform card grids, 10,000 virtualized wrapped cards,
// flattened variable-height tag lists, and open wrapping choices, ahead of time and live.
import {
  button,
  choice,
  column,
  drawing,
  each,
  fill,
  type Fill,
  type Filled,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, larger, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { bringAll } from "./bring-all";

bringAll();

const Harbor = drawing({
  Home: screen({
    Filter: row.wraps({
      All: button("All").on,
      Tag: button.many,
      Clear: button("Clear").onlyIn("filtered"),
      Materials: choice("Oak planking", "Canvas sail", "Ash oars", "Bronze cleats").row.wraps
        .several,
    }),
    Actions: row.wraps.onlyIn("actions")({
      FirstAct: button("Launch").wide(240).rest,
      SecondAct: button("Moor").wide(240).rest,
      ThirdAct: button("Haul").wide(240).rest,
    }),
    Cards: row.wraps({
      Card: column.wide(220).rest.many({
        Heading: title,
        Note: text,
      }),
    }),
    Catalog: row.wraps.rest.scrolls({
      Entry: button.column.wide(200).rest.high(110).many({
        Name: title,
        Kind: text,
      }),
    }),
  }),
});

export interface HarborState {
  readonly tags: readonly string[];
  readonly filtered: boolean;
  readonly actions: boolean;
  readonly materials: readonly (string | number)[];
  readonly cardCount: number;
  readonly catalogCount: number;
}

const MATERIAL_OPTIONS = ["Oak planking", "Canvas sail", "Ash oars", "Bronze cleats"].map(
  (says) => ({ id: says, says }),
);

const DEFAULT_STATE: HarborState = {
  tags: ["Sloops", "Wooden ketches\nwith two masts", "Dinghies", "Schooners", "Yawls"],
  filtered: true,
  actions: false,
  materials: ["Oak planking"],
  cardCount: 5,
  catalogCount: 12,
};

let state: HarborState = DEFAULT_STATE;
let playing: Playing | undefined;
let by = 1;
let isPlain = false;

const root = document.getElementById("app") as HTMLElement;
const noop = (): void => undefined;

function filledOf(now: HarborState): Filled {
  const cards = Array.from({ length: now.cardCount }, (_, id) => id);
  const entries = Array.from({ length: now.catalogCount }, (_, id) => id);
  const cardRow = (id: number): Fill<typeof Harbor, "Card"> => ({
    Heading: `Boat ${id + 1}`,
    Note:
      id % 2 === 0 ? "Ready at the north pier." : "Waiting for the morning tide and fresh paint.",
  });
  const entryRow = (id: number): Fill<typeof Harbor, "Entry"> => ({
    says: `Berth ${id + 1}`,
    onPress: noop,
    Name: `Berth ${id + 1}`,
    Kind: `Pier ${(id % 4) + 1}`,
  });
  return fill(Harbor, "Home", {
    is: now.actions ? "actions" : null,
    Filter: now.filtered ? "filtered" : null,
    All: noop,
    FirstAct: noop,
    SecondAct: noop,
    ThirdAct: noop,
    Tag: each(
      now.tags.map((label, id) => ({ id, label })),
      ({ label }) => ({ says: label, onPress: noop }),
    ),
    Clear: noop,
    Materials: {
      value: now.materials,
      options: MATERIAL_OPTIONS,
      onChoose: (next) => {
        state = { ...state, materials: next };
        playing?.show(filledOf(state));
      },
    },
    Card: each(cards, cardRow),
    Entry: each(entries, entryRow),
  });
}

export interface WrapsApp {
  readonly reset: (
    patch?: Partial<HarborState>,
    options?: { plain?: boolean; larger?: number },
  ) => void;
  readonly update: (patch: Partial<HarborState>) => void;
  readonly writeOnly: (patch?: Partial<HarborState>, largerBy?: number) => void;
  readonly hydrate: (plain?: boolean, largerBy?: number) => void;
  readonly setPlain: (plain: boolean) => void;
  readonly resizeRoot: (wide: number, high: number) => void;
  readonly places: () => readonly string[];
}

function clearDom(): void {
  playing?.close();
  playing = undefined;
  for (const sheet of document.querySelectorAll("style[data-qd]")) {
    sheet.remove();
  }
  root.replaceChildren();
}

const baseSkin = withoutNames(bones);

const wrapsApp: WrapsApp = {
  reset: (patch = {}, options = {}) => {
    clearDom();
    state = { ...DEFAULT_STATE, ...patch };
    by = options.larger ?? 1;
    isPlain = options.plain ?? false;
    playing = play(root, filledOf(state), {
      skin: larger(baseSkin, by),
      isPlain,
      isFlat: true,
    });
  },
  update: (patch) => {
    state = { ...state, ...patch };
    playing?.show(filledOf(state));
  },
  writeOnly: (patch = {}, largerBy = 1) => {
    clearDom();
    state = { ...DEFAULT_STATE, ...patch };
    by = largerBy;
    const { head, body } = write(filledOf(state), larger(baseSkin, by));
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  hydrate: (plain = false, largerBy = by) => {
    by = largerBy;
    isPlain = plain;
    playing = play(root, filledOf(state), {
      skin: larger(baseSkin, by),
      isPlain,
      isFlat: true,
    });
  },
  setPlain: (plain) => {
    isPlain = plain;
    playing?.setPlain(plain);
  },
  resizeRoot: (wide, high) => {
    Object.assign(root.style, { width: `${wide}px`, height: `${high}px` });
  },
  places: () =>
    [...root.querySelectorAll("[class^=b]")].flatMap((one) => {
      if (!one.checkVisibility()) {
        return [];
      }
      const { x, y, width, height } = one.getBoundingClientRect();
      const rounded = [x, y, width, height].map((v) => Math.round(v * 10) / 10);
      return [`${one.className}: ${rounded.join(" ")}`];
    }),
};

Object.assign(window, { wrapsApp });
wrapsApp.reset({}, { plain: root.hasAttribute("data-plain") });
