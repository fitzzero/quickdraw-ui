// Whoever takes a part finds it in three places: on the page, in the lab and in docs/parts.md. Here they are all the same.
import { readdirSync, readFileSync } from "node:fs";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { describe, expect, it } from "vitest";
import { entries } from "#bones/tree";
import { codeOn } from "../../scripts/examples";
import { PART_DRAWINGS } from "./drawings";
import { filesOf, PARTS } from "./parts";

const read = (file: string): string => readFileSync(`demo/parts/${file}`, "utf8");
const [INTRO = "", ...SECTIONS] = readFileSync("docs/parts.md", "utf8").split(/^## /m);
/** What stands below a heading in the docs. */
const below = (title: string): string =>
  SECTIONS.find((section) => section.startsWith(`${title}\n`)) ?? "";

const OTHER_LIBRARIES = [
  "Accordion",
  "AccordionDetails",
  "AccordionSummary",
  "Alert",
  "AlertDialog",
  "AlertTitle",
  "AppBar",
  "AspectRatio",
  "Autocomplete",
  "Avatar",
  "AvatarGroup",
  "Backdrop",
  "Badge",
  "BottomNavigation",
  "Box",
  "Breadcrumbs",
  "Button",
  "Card",
  "CardMedia",
  "Chip",
  "CircularProgress",
  "ClickAwayListener",
  "Collapse",
  "Container",
  "ContextMenu",
  "CssBaseline",
  "DataGrid",
  "DateCalendar",
  "DatePicker",
  "DateRangePicker",
  "DateTimePicker",
  "Dialog",
  "DigitalClock",
  "Divider",
  "Drawer",
  "Dropdown",
  "Fab",
  "Fade",
  "FocusTrap",
  "Gauge",
  "Grid",
  "Grow",
  "Icon",
  "IconButton",
  "ImageList",
  "LineChart",
  "LinearProgress",
  "Link",
  "List",
  "ListItem",
  "Masonry",
  "Menu",
  "MenuItem",
  "Menubar",
  "Meter",
  "MobileStepper",
  "Modal",
  "ModalDialog",
  "NativeSelect",
  "NavigationMenu",
  "NoSsr",
  "Pagination",
  "Paper",
  "Popover",
  "Popper",
  "Portal",
  "PreviewCard",
  "ScrollArea",
  "Select",
  "Separator",
  "Sheet",
  "Skeleton",
  "Slide",
  "Slider",
  "Snackbar",
  "SparkLineChart",
  "SpeedDial",
  "Stack",
  "Stepper",
  "SvgIcon",
  "SwipeableDrawer",
  "Switch",
  "Tab",
  "TabList",
  "TabPanel",
  "Table",
  "TablePagination",
  "Tabs",
  "TimePicker",
  "Timeline",
  "Toast",
  "Toolbar",
  "Tooltip",
  "TreeView",
  "Typography",
  "VisuallyHiddenInput",
  "Zoom",
  "loading",
  "useMediaQuery",
] as const;

describe("every folder is a part", () => {
  const names = PARTS.map(({ name }) => name);
  it("on the page and in the lab", async () => {
    const folders = readdirSync("demo/parts", { withFileTypes: true }).filter((one) =>
      one.isDirectory(),
    );
    expect([...names].sort()).toEqual(folders.map(({ name }) => name).sort());
    const drawings = await Promise.all(
      PARTS.map(async (part) => [`part-${part.name}`, (await filesOf(part)).drawing] as const),
    );
    expect(Object.entries(PART_DRAWINGS)).toEqual(drawings);
  });
  it("in docs/parts.md, in the same order, and each has a line in the table there", () => {
    const titles = [...PARTS.map(({ title }) => title), "A chat"];
    const headings = SECTIONS.map((section) => section.split("\n")[0]);
    expect(headings.slice(0, titles.length)).toEqual(titles);
    const lines = [...INTRO.matchAll(/^\| .+ \| \[(.+)\]\(#\S+\) +\|$/gm)];
    expect(lines.map(([, title]) => title)).toEqual(titles);
  });
  it("points A chat at demo/talk", () => {
    const chat = below("A chat");
    expect(chat).toContain("https://fitzzero.github.io/quickdraw-ui/talk/");
    expect(chat).toContain(
      "https://github.com/fitzzero/quickdraw-ui/blob/main/demo/talk/drawing.ts",
    );
    expect(chat).toContain(
      "https://github.com/fitzzero/quickdraw-ui/blob/main/demo/talk/screen.ts",
    );
  });
});

describe.each(PARTS)("$title", (part) => {
  const { name, title, takes } = part;
  const app = read(`${name}/app.ts`);
  it("stands in docs/parts.md to the letter", () => {
    expect(codeOn(below(title))).toEqual([read(`${name}/drawing.ts`), app]);
  });
  it("has all boxes that are the part itself", async () => {
    const { drawing } = await filesOf(part);
    const paths = entries(drawing).map(({ path }) => path);
    expect(takes.filter((path) => !paths.includes(path))).toEqual([]);
  });
  it("begins without a browser, so a build can write its page", async () => {
    const { app: screen } = await filesOf(part);
    const { body } = write(
      screen.show(screen.start(), () => undefined),
      bones,
    );
    expect(body).toContain("<main");
  });
  it("has no line for a key, a role or the focus, because the page does all of that", () => {
    expect(app).not.toMatch(/\b(?:key(?:down|up|press)?|role|aria-?\w*|tab-?index|focus)\b/i);
  });
});

it("What stands in for a server is in docs/parts.md as well, to the letter", () => {
  expect(codeOn(below("A server to begin with"))).toEqual([read("server.ts")]);
});

it("names every basic part and helper from Material UI, MUI X, Joy UI and Base UI", () => {
  const table = below("If you know another library");
  const missing = OTHER_LIBRARIES.filter((name) => !table.includes(`\`${name}\``));
  expect(missing).toEqual([]);
});
