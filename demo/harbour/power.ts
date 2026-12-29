// The power of the harbour over time: by kinds of things, one by one, or the same hours of other days. Somebody goes into a lane
// and out of it again, and beside the chart stands what they read there.
import { chart, type Chart, meter, ring, sign } from "@fitzzero/quickdraw-ui/chart";
import { each, type Filled, fill } from "@fitzzero/quickdraw-ui/draw";
import Harbour from "./drawing";
import { clockAt, type Level, levelAt, MOST_POWER } from "./numbers";
import { rangesOf } from "./overview";
import type { Does, State } from "./state";

const DAY = 86_400;
const dayAt = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString("en", {
    ...{ day: "numeric", month: "short", timeZone: "UTC" },
  });
const amountOf = (value: number): string => `${value.toFixed(value < 10 ? 2 : 1)} kW`;

function chartOf({ path, view }: State, level: Level, does: Does, isNarrow: boolean): Chart {
  // One goes into a day, and in that into a kind of things. Weeks and months have nothing in them here.
  const isOpen = path.length === 0 || (path.length === 1 && path[0]?.startsWith("day-"));
  return chart({
    ...{ ...level, path, view, amountOf },
    timeOf: level.step < DAY && level.depth !== "weeks" ? clockAt : dayAt,
    levelOf: (value) => String(Math.round(value)),
    onView: (next) => does.set(() => ({ view: next })),
    onBack: does.back,
    ...(isOpen && {
      onOpen: (id) =>
        does.go({ path: [...path, String(id)], view: { ...view, chosen: undefined } }),
    }),
    within: isNarrow ? "Power stage phone" : "Power stage",
    ...(isNarrow && { words: { lane: "Lane phone", mark: "Lane mark phone" } }),
  });
}
export function powerOf(now: State, does: Does): Filled {
  const level = levelAt(now.path);
  const history = chartOf(now, level, does, false);
  const { reads, names, marks, turn } = history;
  const [{ whole }, isSum] = [reads, level.depth === "each"];
  const aboutOf = (id: string | number): string =>
    level.abouts[level.lanes.findIndex((lane) => lane.id === id)] ?? "";
  return fill(
    Harbour,
    "Power",
    {
      ...{ Back: does.back, Which: level.says, "Which says": level.about },
      ...{ "Power range": rangesOf(now, does), Front: { onPress: turn, on: now.view.isFront } },
      ...{ Lane: names, Mark: marks, When: reads.says, Reads: isSum ? "a sum" : null },
      "How much":
        isSum && reads.sum !== null
          ? `${reads.sum.toFixed(1)} of ${MOST_POWER} kW`
          : "One behind the other",
      Whole: meter(whole),
      Part: each(
        reads.lanes,
        (lane, all) => ({
          ...{ "Part sign": sign({ ...all, only: lane.id }), "Part name": lane.name },
          ...{ "Part about": aboutOf(lane.id), "Part now": lane.says },
          "Part meter": meter({ ...all, most: all.most / 2, only: lane.id }),
        }),
        whole,
      ),
      Ring: ring({ ...whole, says: `By part at ${reads.says}` }),
    },
    { behind: history },
  );
}
export function powerPhoneOf(now: State, does: Does): Filled {
  const level = levelAt(now.path);
  const history = chartOf(now, level, does, true);
  const { reads, names, marks, turn } = history;
  return fill(
    Harbour,
    "Power phone",
    {
      ...{ "Back phone": does.back, "Which phone": level.says, "Front phone": turn },
      ...{ "At phone": reads.says, "Lane phone": names, "Lane mark phone": marks },
      "Much phone": reads.sum === null ? "" : `${reads.sum.toFixed(1)} of ${MOST_POWER} kW`,
      "Range phone": rangesOf(now, does),
    },
    { behind: history },
  );
}
