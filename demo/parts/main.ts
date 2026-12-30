// All parts to take, one at a time: one sees it run, or its code. What somebody chooses stands in the address: `?part=menu`,
// `&look=night` and `&code`. What stands there behind the `#` belongs to the part itself.
// `&no` lets its server say no once, `&after=300` lets it answer sooner, `&text=2` makes the words of the part larger, and
// `&plain` leaves it to the browser.
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { type Acts, addressFor, askedBy, codeFor, listFor, type Now } from "./around";
import look from "./around-look";
import { playPart } from "./stage";

/** So long one reads "Copied". */
const READ = 2000;
const homes = ["app", "list", "code"].map((id) => document.getElementById(id) as HTMLElement);
const [app, list, code] = homes as [HTMLElement, HTMLElement, HTMLElement];
const narrow = matchMedia("(max-width: 50em)");
let now: Now = { ...askedBy(location.search), copied: undefined };

let later = 0;
const acts: Acts = {
  to: (part) => addressFor({ ...now, part }, location.search),
  go: (next) => {
    const address = addressFor({ ...now, ...next }, location.search);
    history.replaceState(history.state, "", address + location.hash);
    follow();
  },
  copy: ({ id, words }) => {
    // Without `https`, there's no clipboard, and somebody can refuse it. Then one marks the lines by hand.
    void navigator.clipboard?.writeText(words).then(
      () => {
        show({ copied: id });
        clearTimeout(later);
        later = window.setTimeout(() => show({ copied: undefined }), READ);
      },
      () => undefined,
    );
  },
};
/** One document has room for one page, and so has each shadow root. */
function playIn(home: HTMLElement, page: Filled): Playing {
  const room = document.createElement("div");
  room.style.height = "100%";
  home.attachShadow({ mode: "open" }).append(room);
  return play(room, page, { skin: look, isPlain: true });
}
const ways = playIn(list, listFor(now, acts, narrow.matches));
const files = playIn(code, codeFor(now, acts));
function show(next: Partial<Now>): void {
  now = { ...now, ...next };
  document.title = `${now.part.title} · Parts to take`;
  [app.hidden, code.hidden] = [now.isCode, !now.isCode];
  ways.show(listFor(now, acts, narrow.matches));
  files.show(codeFor(now, acts));
  // It stands beside what this page is about.
  list.shadowRoot?.querySelector("main")?.setAttribute("role", "group");
}
/** Whatever somebody has chosen is in sight in the list, however long that is. */
function find(): void {
  const chosen = list.shadowRoot?.querySelectorAll("[aria-current],[aria-pressed=true]");
  for (const one of chosen ?? []) {
    one.scrollIntoView({ block: "nearest", inline: "center" });
  }
}

show({});
find();
const asked = new URLSearchParams(location.search);
const dress = playPart(app, now.part, {
  look: now.look,
  text: Number(asked.get("text") ?? 1),
  isPlain: asked.has("plain"),
});
/** One sees what the address says, also after a step back. */
function follow(): void {
  const { look: before } = now;
  show(askedBy(location.search));
  find();
  if (now.look !== before) {
    void dress.then((to) => to(now.look));
  }
}
addEventListener("popstate", follow);
narrow.addEventListener("change", () => {
  show({});
  find();
});
