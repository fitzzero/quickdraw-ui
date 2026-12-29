// The app for print.spec.ts: what code draws, on its way onto paper. The page with a chart is the one of docs/charts.md.
import { chart, type Lane } from "@fitzzero/quickdraw-ui/chart";
import {
  button,
  column,
  drawing,
  each,
  type Filled,
  fill,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { scene } from "@fitzzero/quickdraw-ui/scene";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { sketch } from "@fitzzero/quickdraw-ui/sketch";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Pages = drawing({
  Power: screen({
    Head: row({ At: text("13:10").example.rest, Front: button("Front") }),
    Middle: column.rest({
      History: picture.rest,
      Words: row.high(24)({ Lane: button.many.placed, Mark: text.many.placed }),
    }),
  }),
  Behind: screen({
    Title: title("Power"),
    Stage: column.rest({ Names: row({ Lane: button.many.placed, Mark: text.many.placed }) }),
  }),
  Harbour: screen({
    Place: title("Harbour"),
    Stage: column.rest({ Things: row({ Thing: button.many.placed, Plot: text.many.placed }) }),
  }),
  Meters: screen({
    Meter: row.many({ Name: text, Level: picture.wide(80).high(10) }),
    Sky: picture.rest,
  }),
});
export type Name = "Power" | "Behind" | "Wall" | "Harbour" | "Meters";
export interface App {
  readonly show: (name: Name) => void;
  /** The same page as a build writes it, with nothing in it that runs. */
  readonly written: (name: Name) => string;
}
const lanes: readonly Lane[] = ["Cranes", "Boats", "Shops"].map((name, n) => ({
  ...{ id: name, name, kind: name },
  of: Array.from({ length: 289 }, (_, k) => 4 + n + 3 * Math.sin(k / (20 + n * 7) + n) ** 2),
}));
const line = (says: string) =>
  sketch(says, (pen, { wide, high, paper }) =>
    pen.beam([0, high / 2], [wide, high / 2], { ink: paper.ink, thick: 4 }),
  );
function pageOf(name: Name): Filled {
  const day = { lanes, most: 32, unit: "kW", from: 0, step: 300 };
  if (name === "Meters") {
    // Nothing on this page has a place of its own. So what lies behind it is on the paper as well.
    return fill(
      Pages,
      "Meters",
      {
        Meter: each(["Gate", "Shed"], (id) => ({ Name: id, Level: line(`${id}, all of it`) })),
        Sky: line("The sky"),
      },
      { behind: line("") },
    );
  }
  if (name === "Behind") {
    const behind = chart({ says: "Power of the last 24 hours", ...day, within: "Stage" });
    return fill(Pages, "Behind", { Lane: behind.names, Mark: behind.marks }, { behind });
  }
  if (name === "Wall") {
    // It has all of the page. So a build can draw it already, and its names stand in their row until a script comes.
    const behind = chart({ says: "Power of the last 24 hours", ...day });
    return fill(Pages, "Behind", { Lane: behind.names, Mark: behind.marks }, { behind });
  }
  if (name === "Harbour") {
    const things = ["Crane", "Shed", "Gate"].map((id, n) => ({
      ...{ id, name: id, floor: 4, high: 2 + n * 2, says: `${id}, ${2 + n * 2} kilowatts` },
    }));
    const behind = scene({ says: "What is there", things, most: 8, within: "Stage" });
    return fill(Pages, "Harbour", { Thing: behind.names, Plot: behind.marks }, { behind });
  }
  const history = chart({ says: "Power of the last 24 hours", ...day });
  return fill(Pages, "Power", {
    ...{ History: history, Lane: history.names, Mark: history.marks },
    ...{ At: history.reads.says, Front: history.turn },
  });
}
const skin = withoutNames(bones);
const root = document.getElementById("app") as HTMLElement;
const isPlain = root.dataset["plain"] !== undefined;
const playing = play(root, pageOf("Power"), { skin, isPlain });
const app: App = {
  show: (name) => playing.show(pageOf(name)),
  written: (name) => {
    const { head, body } = write(pageOf(name), skin);
    return `<!doctype html><html><head>${head}<style>body{margin:0}</style></head><body><div class="qd" style="width:900px;height:640px">${body}</div></body></html>`;
  },
};
Object.assign(window, { app });
