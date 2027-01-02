import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Entry {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly isOpen: boolean;
}
interface State {
  readonly entries: readonly Entry[];
}

const EntryRow = (
  { id, question, answer, isOpen }: Entry,
  set: Setter<State>,
): Fill<typeof Drawing, "Help.List.Entry"> => ({
  is: isOpen ? "open" : null,
  Question: {
    says: question,
    onPress: () =>
      set(({ entries }) => ({
        entries: entries.map((one) => (one.id === id ? { ...one, isOpen: !one.isOpen } : one)),
      })),
  },
  Answer: answer,
});

export const app: Screen<State> = {
  start: () => ({
    entries: [
      {
        id: "cost",
        question: "What does it cost?",
        answer: "Nothing for up to ten people.",
        isOpen: false,
      },
      {
        id: "leave",
        question: "Can we take our lists with us?",
        answer: "Yes, as a file at any time.",
        isOpen: false,
      },
      {
        id: "phone",
        question: "Does it run on a phone?",
        answer: "In every browser, without an install.",
        isOpen: false,
      },
    ],
  }),
  show: (now, set) =>
    fill(Drawing, "Help", {
      Entry: { ...each(now.entries, EntryRow, set), says: "Questions" },
    }),
};
