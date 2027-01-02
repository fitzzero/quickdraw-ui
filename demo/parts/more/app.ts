import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { server } from "../server";
import Drawing from "./drawing";

const BATCH = 2;
interface State {
  readonly entries: readonly string[];
  readonly hasMore: boolean;
  readonly isAsking: boolean;
  readonly isWrong: boolean;
}

const EntryRow = (entry: string): string => entry;

function moreOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Log"> {
  const { entries, hasMore, isAsking, isWrong } = now;
  const load = async (): Promise<void> => {
    set(() => ({ isAsking: true, isWrong: false }));
    try {
      const next = await server.more(entries.length);
      set((before) => ({
        entries: [...before.entries, ...next],
        hasMore: next.length === BATCH,
        isAsking: false,
      }));
    } catch {
      set(() => ({ isAsking: false, isWrong: true }));
    }
  };
  return {
    List: [...(hasMore ? ["more" as const] : []), ...(isWrong ? ["wrong" as const] : [])],
    Entry: { ...each(entries, EntryRow), says: "Harbour log" },
    More: isAsking ? { says: "One moment…", onPress: null } : load,
  };
}

export const app: Screen<State> = {
  start: () => ({
    entries: ["08:15 · North gate opened", "09:40 · Nordlys tied up"],
    hasMore: true,
    isAsking: false,
    isWrong: false,
  }),
  show: (now, set) => fill(Drawing, "Log", moreOf(now, set)),
};
