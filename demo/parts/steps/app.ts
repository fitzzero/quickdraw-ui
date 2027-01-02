import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const ORDER = ["boat", "nights", "contact", "check"] as const;
type Step = (typeof ORDER)[number] | "done";
interface State {
  readonly step: Step;
  readonly boat: string;
  readonly nights: string;
  readonly email: string;
}

function stepsOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Booking"> {
  const { step, boat, nights, email } = now;
  const go = (next: Step): void => set(() => ({ step: next }));
  const at = ORDER.indexOf(step as (typeof ORDER)[number]);
  const toNights = boat.trim() === "" ? null : () => go("nights");
  const toContact = Number(nights) > 0 ? () => go("contact") : null;
  const toCheck = email.includes("@") ? () => go("check") : null;
  const count = Number(nights);
  return {
    Where: at < 0 ? "Done" : `Step ${at + 1} of ${ORDER.length}`,
    Step: step,
    Boat: {
      value: boat,
      onType: (words) => set(() => ({ boat: words })),
      onEnter: () => toNights?.(),
    },
    "To nights": toNights,
    Nights: {
      value: nights,
      least: 1,
      onType: (words) => set(() => ({ nights: words })),
      onEnter: () => toContact?.(),
    },
    "Back to boat": () => go("boat"),
    "To contact": toContact,
    Email: {
      value: email,
      onType: (words) => set(() => ({ email: words })),
      onEnter: () => toCheck?.(),
    },
    "Back to nights": () => go("nights"),
    "To check": toCheck,
    Summary: `${boat.trim()}, ${nights} ${count === 1 ? "night" : "nights"}, ${email.trim()}`,
    "Back to contact": () => go("contact"),
    Book: () => go("done"),
    Note: `We sent a note to ${email.trim()}.`,
    Again: () => set(() => ({ step: "boat", boat: "", nights: "1", email: "" })),
  };
}

export const app: Screen<State> = {
  start: () => ({ step: "boat", boat: "Nordlys", nights: "2", email: "ada@example.com" }),
  show: (now, set) => fill(Drawing, "Booking", stepsOf(now, set)),
};
