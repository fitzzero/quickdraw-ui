// The app for lab.spec.ts with 30 pages and 90 parts. The first page has 24 looks, and the first part is on all of them.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";

const lines = (count: number, line: (at: number) => string): string =>
  Array.from({ length: count }, (_, at) => line(at)).join("");
const page = (at: number): string => `Page ${at}: screen, 1280 x 800, row
  Side: 240 wide
${lines(10, (k) => `    Link ${k}: link\n`)}  Main: rest
    First: same as Part 0
${lines(at === 0 ? 23 : 3, (k) => `    Says ${k}: text "Look ${k}", only in look ${k}\n`)}${lines(3, (k) => `    Part ${k}: same as Part ${at * 3 + k}\n`)}`;
const part = (at: number): string => `Part ${at}: row
  Who: text "Name ${at}", rest
  Go: button
  Wait: text "One moment", only in busy
`;
const { tree } = readText(lines(30, page) + lines(90, part));
/** Each page that somebody lays out gets an open shadow root of its own, and so does the lab itself. */
let laid = 0;
const { attachShadow } = Element.prototype;
Element.prototype.attachShadow = function count(how): ShadowRoot {
  laid += how.mode === "open" ? 1 : 0;
  return attachShadow.call(this, how);
};
const element = document.getElementById("app") as HTMLElement;
location.hash = "#app/Page+0";
openLab(element, { drawings: { app: tree as unknown as Drawing } });
// Right after it has opened: how many it has laid out, and how many looks one sees.
const looks = [...(element.firstElementChild?.shadowRoot?.querySelectorAll("figure") ?? [])];
const isSeen = (one: Element): boolean => one.getBoundingClientRect().top < innerHeight;
Object.assign(window, { opened: { laid, seen: looks.filter(isSeen).length } });
