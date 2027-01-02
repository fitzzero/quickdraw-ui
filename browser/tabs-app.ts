// Test app for browser/tabs.spec.ts: horizontal, vertical, scrolling, and dual tablists,
// single and many-row folds, Nav/Main landmark collision checks, and ahead write() hydration.
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
  title,
} from "#draw/index";
import { asLook, dress } from "#flesh/dress";
import { bones } from "#skin/bones";
import { write } from "#twin/write";
import { play, type Playing } from "#web/index";

const SCROLL_TABS = [
  "Tab 1",
  "Tab 2",
  "Tab 3",
  "Tab 4",
  "Tab 5",
  "Tab 6",
  "Tab 7",
  "Tab 8",
] as const;
type ScrollTab = (typeof SCROLL_TABS)[number];

const TabsDrawing = drawing({
  Settings: screen.wide(760).high(1060)({
    Heading: title("Settings"),
    Nav: row({
      Mine: button("Mine").to("My name", "shows"),
      Team: button("Team").to("Members", "shows"),
      Plan: button("Plan").to("Billing", "shows"),
    }),
    Main: column.states({
      mine: {
        "Name label": text("Your name").for("My name"),
        "My name": field("Ada").takes("name"),
      },
      team: {
        Members: text("Five people").example,
        Invite: button("Invite"),
      },
      plan: {
        Billing: text("Free plan"),
      },
    }),
    SecondRow: row({
      Day: button("Day").to("Day text", "shows"),
      Week: button("Week").to("Week text", "shows"),
    }),
    SecondPane: column.states({
      day: { "Day text": text("Today only") },
      week: { "Week text": text("All seven days") },
    }),
    Side: row({
      SideWays: column.wide(120)({
        North: button("North").to("North view", "shows"),
        South: button("South").to("South view", "shows"),
      }),
      SidePane: column.rest.states({
        north: { "North view": text("Harbour north") },
        south: { "South view": text("Harbour south") },
      }),
    }),
    Many: row.wide(260).scrolls({
      "Tab 1": button("Tab 1").to("View 1", "shows"),
      "Tab 2": button("Tab 2").to("View 2", "shows"),
      "Tab 3": button("Tab 3").to("View 3", "shows"),
      "Tab 4": button("Tab 4").to("View 4", "shows"),
      "Tab 5": button("Tab 5").to("View 5", "shows"),
      "Tab 6": button("Tab 6").to("View 6", "shows"),
      "Tab 7": button("Tab 7").to("View 7", "shows"),
      "Tab 8": button("Tab 8").to("View 8", "shows"),
    }),
    ManyPane: column.states({
      t1: { "View 1": text("Pane 1") },
      t2: { "View 2": text("Pane 2") },
      t3: { "View 3": text("Pane 3") },
      t4: { "View 4": text("Pane 4") },
      t5: { "View 5": text("Pane 5") },
      t6: { "View 6": text("Pane 6") },
      t7: { "View 7": text("Pane 7") },
      t8: { "View 8": text("Pane 8") },
    }),
    More: button("Price details").at("left").to("Details", "unfolds"),
    Details: column.onlyIn("details")({
      Tax: text("Tax included"),
    }),
    Faq: column({
      Entry: column.many({
        Question: button("What does it cost?").example.to("Answer", "unfolds"),
        Answer: text("Nothing.").example.onlyIn("open"),
      }),
    }),
  }),
  TallSettings: screen.scrolls.wide(420).high(340)({
    Hero: column.high(520)({
      HeroTitle: title("Above the fold"),
      HeroBody: text("This intro fills the initial viewport above the tab bars."),
    }),
    TallWays: row({
      TallMine: button("Mine").to("Tall mine view", "shows"),
      TallTeam: button("Team").to("Tall team view", "shows"),
    }),
    TallPane: column.states({
      mine: { "Tall mine view": text("Mine details") },
      team: { "Tall team view": text("Team details") },
    }),
    TallMany: row.wide(240).scrolls({
      "Tab 1": button("Tab 1").to("Tall view 1", "shows"),
      "Tab 2": button("Tab 2").to("Tall view 2", "shows"),
      "Tab 3": button("Tab 3").to("Tall view 3", "shows"),
      "Tab 4": button("Tab 4").to("Tall view 4", "shows"),
      "Tab 5": button("Tab 5").to("Tall view 5", "shows"),
      "Tab 6": button("Tab 6").to("Tall view 6", "shows"),
      "Tab 7": button("Tab 7").to("Tall view 7", "shows"),
      "Tab 8": button("Tab 8").to("Tall view 8", "shows"),
    }),
    TallManyPane: column.states({
      t1: { "Tall view 1": text("Pane 1") },
      t2: { "Tall view 2": text("Pane 2") },
      t3: { "Tall view 3": text("Pane 3") },
      t4: { "Tall view 4": text("Pane 4") },
      t5: { "Tall view 5": text("Pane 5") },
      t6: { "Tall view 6": text("Pane 6") },
      t7: { "Tall view 7": text("Pane 7") },
      t8: { "Tall view 8": text("Pane 8") },
    }),
  }),
});

type ScrollState = "t1" | "t2" | "t3" | "t4" | "t5" | "t6" | "t7" | "t8";
export interface TabsAppState {
  tab: "mine" | "team" | "plan";
  second: "day" | "week";
  side: "north" | "south";
  scrollTab: ScrollState;
  name: string;
  details: boolean;
  openFaq: readonly string[];
  counter: number;
}

const SCROLL_MAP: Readonly<Record<ScrollTab, ScrollState>> = {
  "Tab 1": "t1",
  "Tab 2": "t2",
  "Tab 3": "t3",
  "Tab 4": "t4",
  "Tab 5": "t5",
  "Tab 6": "t6",
  "Tab 7": "t7",
  "Tab 8": "t8",
};

const FAQS = [
  { id: "cost", q: "What does it cost?", a: "Nothing." },
  { id: "export", q: "Can I export?", a: "Any time." },
  { id: "offline", q: "Does it work offline?", a: "Reads stay open." },
] as const;

export interface TabsApp {
  readonly setPlain: (isPlain: boolean) => void;
  readonly update: (patch: Partial<TabsAppState>) => void;
  readonly mountAhead: (initial?: Partial<TabsAppState>) => {
    readonly aheadHtml: string;
    readonly isTaken: boolean;
  };
  readonly mountTall: (initial?: Partial<TabsAppState>, startHidden?: boolean) => void;
  readonly reveal: () => void;
}

const root = document.getElementById("app") as HTMLElement;
const isPlainStart = root.hasAttribute("data-plain");
const skin = dress(TabsDrawing, asLook(bones));

let state: TabsAppState = {
  tab: "mine",
  second: "day",
  side: "north",
  scrollTab: "t7",
  name: "Ada",
  details: false,
  openFaq: [],
  counter: 0,
};
let notify: (() => void) | undefined;

function filledOf(now: TabsAppState, set: (patch: Partial<TabsAppState>) => void): Filled {
  return fill(TabsDrawing, "Settings", {
    is: now.details ? "details" : null,
    Mine: () => set({ tab: "mine" }),
    Team: () => set({ tab: "team" }),
    Plan: () => set({ tab: "plan" }),
    Main: now.tab,
    "My name": { value: now.name, onType: (name) => set({ name }) },
    Members: `Five people (${now.counter})`,
    Invite: () => set({ counter: now.counter + 1 }),
    Day: () => set({ second: "day" }),
    Week: () => set({ second: "week" }),
    SecondPane: now.second,
    North: () => set({ side: "north" }),
    South: () => set({ side: "south" }),
    SidePane: now.side,
    "Tab 1": () => set({ scrollTab: SCROLL_MAP["Tab 1"] }),
    "Tab 2": () => set({ scrollTab: SCROLL_MAP["Tab 2"] }),
    "Tab 3": () => set({ scrollTab: SCROLL_MAP["Tab 3"] }),
    "Tab 4": () => set({ scrollTab: SCROLL_MAP["Tab 4"] }),
    "Tab 5": () => set({ scrollTab: SCROLL_MAP["Tab 5"] }),
    "Tab 6": () => set({ scrollTab: SCROLL_MAP["Tab 6"] }),
    "Tab 7": () => set({ scrollTab: SCROLL_MAP["Tab 7"] }),
    "Tab 8": () => set({ scrollTab: SCROLL_MAP["Tab 8"] }),
    ManyPane: now.scrollTab,
    More: () => set({ details: !now.details }),
    Entry: {
      ...each(
        FAQS,
        ({ id, q, a }, openFaq) => ({
          is: openFaq.includes(id) ? ("open" as const) : null,
          Question: {
            says: q,
            onPress: () =>
              set({
                openFaq: openFaq.includes(id) ? openFaq.filter((x) => x !== id) : [...openFaq, id],
              }),
          },
          Answer: a,
        }),
        now.openFaq,
      ),
      says: "Questions",
    },
  });
}

function filledTallOf(now: TabsAppState, set: (patch: Partial<TabsAppState>) => void): Filled {
  return fill(TabsDrawing, "TallSettings", {
    TallMine: () => set({ tab: "mine" }),
    TallTeam: () => set({ tab: "team" }),
    TallPane: now.tab === "team" ? "team" : "mine",
    "Tab 1": () => set({ scrollTab: SCROLL_MAP["Tab 1"] }),
    "Tab 2": () => set({ scrollTab: SCROLL_MAP["Tab 2"] }),
    "Tab 3": () => set({ scrollTab: SCROLL_MAP["Tab 3"] }),
    "Tab 4": () => set({ scrollTab: SCROLL_MAP["Tab 4"] }),
    "Tab 5": () => set({ scrollTab: SCROLL_MAP["Tab 5"] }),
    "Tab 6": () => set({ scrollTab: SCROLL_MAP["Tab 6"] }),
    "Tab 7": () => set({ scrollTab: SCROLL_MAP["Tab 7"] }),
    "Tab 8": () => set({ scrollTab: SCROLL_MAP["Tab 8"] }),
    TallManyPane: now.scrollTab,
  });
}

function update(patch: Partial<TabsAppState>): void {
  state = { ...state, ...patch };
  notify?.();
}

let playing: Playing = play(
  root,
  {
    start: () => state,
    follow: (set) => {
      notify = () => set(() => state);
      return () => {
        notify = undefined;
      };
    },
    show: (now) => filledOf(now, update),
  },
  { skin, isPlain: isPlainStart },
);

const tabsApp: TabsApp = {
  setPlain: (isPlain) => playing.setPlain(isPlain),
  update,
  mountAhead: (initial = {}) => {
    playing.close();
    state = { ...state, ...initial };
    const written = write(filledOf(state, update), skin);
    root.innerHTML = `${written.head}${written.body}`;
    const aheadHtml = root.querySelector("main")?.outerHTML ?? "";
    playing = play(
      root,
      {
        start: () => state,
        follow: (set) => {
          notify = () => set(() => state);
          return () => {
            notify = undefined;
          };
        },
        show: (now) => filledOf(now, update),
      },
      { skin, isPlain: true },
    );
    const isTaken =
      (root.querySelector("main")?.outerHTML ?? "") !== "" && aheadHtml.includes('role="tablist"');
    return { aheadHtml, isTaken };
  },
  mountTall: (initial = {}, startHidden = false) => {
    playing.close();
    document.head.querySelectorAll("style[data-qd]").forEach((s) => s.remove());
    state = { ...state, ...initial };
    root.innerHTML = "";
    root.style.width = "420px";
    root.style.height = "340px";
    root.style.display = startHidden ? "none" : "";
    playing = play(
      root,
      {
        start: () => state,
        follow: (set) => {
          notify = () => set(() => state);
          return () => {
            notify = undefined;
          };
        },
        show: (now) => filledTallOf(now, update),
      },
      { skin, isPlain: isPlainStart },
    );
  },
  reveal: () => {
    root.style.display = "";
  },
};

Object.assign(window, { tabsApp });
