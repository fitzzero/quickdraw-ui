import {
  button,
  column,
  drawing,
  field,
  fill,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, inLight, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";

export interface Shared {
  readonly failHome: boolean;
  readonly failWeek: boolean;
}

const Drawing = drawing({
  Bar: row({
    Home: link("Home"),
    Week: link("Week"),
    Late: link("Late"),
    Section: link("Section"),
  }),
  Home: screen({
    Bar: same("Bar"),
    Name: title("Home"),
    Find: field("Find"),
  }),
  Week: screen({
    Bar: same("Bar"),
    Name: title("Week 1").example,
    Next: button("Next week"),
    Close: button("Close"),
    Note: field("Note"),
  }),
  Nowhere: screen({
    Bar: same("Bar"),
    Name: title("Not found"),
    Path: text("/").example,
  }),
  Wrap: column({}),
});

const bar = ({ here }: Now<Shared>) => ({
  Home: { to: app.to("/"), on: here.path === "/" },
  Week: { to: app.to("/week"), on: here.path === "/week" },
  Late: { to: app.to("/late"), on: here.path === "/late" },
  Section: "#section",
});

const home: Page<Shared, "/?find"> = {
  tab: "Home",
  show: ({ failHome, find = "", ...now }, set) => {
    if (failHome) {
      throw new Error("Home cannot show now");
    }
    return fill(Drawing, "Home", {
      Bar: bar({ failHome, ...now }),
      Find: { value: find, onType: (words) => set(() => ({ find: words || undefined })) },
    });
  },
};

const week: Page<Shared, "/week?at&note"> = {
  tab: ({ at }) => `Week ${at ?? "1"}`,
  show: ({ failWeek, at, note = "", ...now }, set, step) => {
    if (failWeek) {
      throw new Error("Week cannot show now");
    }
    const number = Number(at) || 1;
    return fill(Drawing, "Week", {
      Bar: bar({ failWeek, ...now }),
      Name: `Week ${number}`,
      Next: () => step(() => ({ at: String(number + 1) })),
      Close: () => {
        if (!app.back()) {
          app.replace("/");
        }
      },
      Note: { value: note, onType: (words) => set(() => ({ note: words || undefined })) },
    });
  },
};

const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => fill(Drawing, "Nowhere", { Bar: bar(now), Path: now.here.path }),
};

export const app = pages(
  {
    "/?find": home,
    "/week?at&note": week,
    "/late": () => import("./pages-followups-late"),
  },
  {
    nowhere,
    skin: withoutNames(inLight(bones)),
    start: (): Shared => ({ failHome: false, failWeek: false }),
  },
);

export interface FollowupsWindow {
  readonly app: typeof app;
}

const root = document.getElementById("app") as HTMLElement;
Object.assign(window, { app });
await app.play(root);
