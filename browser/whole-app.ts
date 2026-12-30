// The app for still-whole.spec.ts: a long page, and one with a long dialog on it. The dialog scrolls as a whole because there is too
// little room for it, and the page does so with very large letters.
import { column, drawing, each, fill, row, screen, table, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Drawing = drawing({
  Long: screen({ Hint: text, Line: row.many({ Words: text }) }),
  Short: screen({
    Below: text("Below"),
    Rules: column.over("Short").at("middle")({
      Note: text,
      Rule: row.many({ Says: text }),
      Fees: table({ Fee: row.many({ What: text, Price: text }) }),
    }),
  }),
});
export interface State {
  readonly isDialog: boolean;
  readonly hint: string;
  /** The lines have these numbers. */
  readonly lines: readonly number[];
  /** In a dialog, they can stand in a table. */
  readonly isTable: boolean;
}
/** What the window has of it. */
export interface WholeApp {
  readonly set: Setter<State>;
}

const lines = Array.from({ length: 60 }, (_, k) => k + 1);
const start: State = { isDialog: false, hint: "A hint", lines, isTable: false };
play(
  document.getElementById("app") as HTMLElement,
  {
    start: () => start,
    follow: (set: Setter<State>) => {
      Object.assign(window, { app: { set } satisfies WholeApp });
      return () => undefined;
    },
    show: ({ isDialog, hint, lines: all, isTable }: State, set: Setter<State>) =>
      isDialog
        ? fill(Drawing, "Short", {
            Rules: {
              onClose: () => set(() => ({ isDialog: false })),
              Note: hint,
              Rule: each(isTable ? [] : all, (nth) => ({ Says: `Line ${nth}` })),
              Fee: each(isTable ? all : [], (nth) => ({
                What: `Line ${nth}`,
                Price: `${nth} a day`,
              })),
            },
          })
        : fill(Drawing, "Long", {
            Hint: hint,
            Line: each(all, (nth) => ({ Words: `Line ${nth}` })),
          }),
  },
  { skin: bones },
);
