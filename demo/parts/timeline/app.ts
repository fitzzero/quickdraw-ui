import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Event {
  readonly id: number;
  readonly when: string;
  readonly title: string;
  readonly about: string;
}
interface State {
  readonly events: readonly Event[];
  readonly isClosed: boolean;
}

const CLOSING: Event = {
  id: 3,
  when: "18:00",
  title: "Gate closed",
  about: "Night watch on duty.",
};

const EventRow = ({ when, title, about }: Event): Fill<typeof Drawing, "History.Log.Event"> => ({
  When: when,
  Title: title,
  About: about,
});

export const app: Screen<State> = {
  start: () => ({
    events: [
      { id: 2, when: "14:20", title: "Nordlys tied up", about: "Berth 4, two nights." },
      { id: 1, when: "08:15", title: "North gate opened", about: "Day watch on duty." },
    ],
    isClosed: false,
  }),
  show: ({ events, isClosed }, set) =>
    fill(Drawing, "History", {
      Add: isClosed
        ? null
        : () => set((now) => ({ events: [CLOSING, ...now.events], isClosed: true })),
      Event: { ...each(events, EventRow), says: "What happened" },
    }),
};
