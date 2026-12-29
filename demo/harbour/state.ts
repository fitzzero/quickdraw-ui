// Where somebody is in the harbour. All of it stands in the address, so the same address is always the same picture:
// `?page=power&path=day-0,crane` is the power of all cranes, `?thing=crane-4` lights one of them, and `?quarter=40` is a moment of
// the day that one can play.
import type { ChartView } from "@fitzzero/quickdraw-ui/chart";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { type Kind, KINDS, QUARTERS } from "./numbers";

const PAGES = ["harbour", "power", "wall"] as const;
export interface State {
  readonly page: (typeof PAGES)[number];
  /** Which lanes led here: one of the last days, and in that one kind of things. */
  readonly path: readonly string[];
  readonly view: ChartView;
  /** The thing that is lit, in the scene and in the list. */
  readonly thing: string | undefined;
  /** The thing that somebody is at in the scene. That's only for this moment, so no address says it. */
  readonly pointed?: string | undefined;
  readonly kind: Kind | undefined;
  /** While the last day is played: which quarter of an hour one sees. */
  readonly quarter: number | undefined;
  /** So often new numbers have come. */
  readonly beat: number;
  /** Somebody wants to know what needs a look. */
  readonly isAsked: boolean;
}
/** What a press can do. */
export interface Does {
  readonly set: Setter<State>;
  /** Goes to another page, or further into this one. The back button leads back from there. */
  readonly go: (to: Partial<State>) => void;
  readonly back: () => void;
  /** Plays the last day, or stops it. */
  readonly play: (isOn: boolean) => void;
}

export function stateAt(search: string): State {
  const asked = new URLSearchParams(search);
  const numberIn = (name: string): number | undefined => {
    const number = Number(asked.get(name) ?? Number.NaN);
    return Number.isFinite(number) ? number : undefined;
  };
  const wordIn = (name: string): string | undefined => asked.get(name) ?? undefined;
  const quarter = numberIn("quarter");
  return {
    page: PAGES.find((one) => one === asked.get("page")) ?? "harbour",
    path: (asked.get("path") ?? "day-0").split(",").filter(Boolean),
    view: {
      ...{ at: numberIn("at"), chosen: wordIn("lane") },
      isFront: asked.has("front") ? asked.get("front") !== "no" : undefined,
    },
    thing: wordIn("thing"),
    kind: KINDS.find(({ id }) => id === asked.get("kind"))?.id,
    quarter: quarter && Math.min(QUARTERS, Math.max(0, Math.round(quarter))),
    beat: numberIn("beat") ?? 0,
    isAsked: asked.has("looks"),
  };
}
/** The same address with this state in it. Everything else that stands there stays. */
export function addressOf(state: State, search: string): string {
  const { page, path, view, thing, kind, quarter, isAsked } = state;
  const isPower = page === "power";
  const front = view.isFront === undefined ? undefined : view.isFront ? "" : "no";
  const all = new URLSearchParams(search);
  const says: Readonly<Record<string, string | undefined>> = {
    page: page === "harbour" ? undefined : page,
    path: isPower ? path.join() : undefined,
    at: isPower && view.at !== undefined ? String(Math.round(view.at)) : undefined,
    lane: isPower && view.chosen !== undefined ? String(view.chosen) : undefined,
    front: isPower ? front : undefined,
    ...{ thing, kind, quarter: quarter === undefined ? undefined : String(quarter) },
    looks: isAsked ? "" : undefined,
  };
  for (const [name, value] of Object.entries(says)) {
    if (value === undefined) {
      all.delete(name);
    } else {
      all.set(name, value);
    }
  }
  // As somebody would write it: `?still&kind=crane`.
  const query = all
    .toString()
    .replaceAll("%2C", ",")
    .replaceAll(/=(?=&|$)/g, "");
  return query === "" ? "?" : `?${query}`;
}
