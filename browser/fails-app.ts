// The app for fails.spec.ts: its own code fails when a test tells it something that it doesn't expect.
import { column, drawing, each, fill, row, screen, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

export interface State {
  readonly boss: string | null;
  readonly people: readonly string[];
}
/** What the window has of it. */
export interface App {
  readonly set: Setter<State>;
}

const Team = drawing({
  Team: screen({
    Boss: text,
    All: column.rest.scrolls({ Person: row.many.high(50)({ Name: text.rest }) }),
  }),
});
play<State>(
  document.getElementById("app") as HTMLElement,
  {
    start: () => ({ boss: "Cleo", people: ["Ada", "Ben"] }),
    follow: (set) => {
      Object.assign(window, { app: { set } satisfies App });
      return () => undefined;
    },
    show: ({ boss, people }) => {
      if (boss === null) {
        throw new Error("Nobody leads the team");
      }
      return fill(Team, "Team", {
        Boss: boss,
        Person: each(people, (name) => ({ Name: name })),
      });
    },
  },
  { skin: bones },
);
