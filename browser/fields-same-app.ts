// The app for fields.spec.ts when a page repeats a top-level field part under the part's own name (`Mail: same as Mail`).
import { drawing, field, fill, type Filled, same, screen, text } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Join: screen({
    "Reply label": text("Reply address").for("Reply"),
    Reply: same("Mail"),
    "Mail label": text("Work address").for("Mail"),
    Mail: same("Mail"),
    "Mail hint": text("Used for alerts.").for("Mail"),
    "Mail mistake": text("No post gets there.").for("Mail").onlyIn("wrong"),
  }),
  Mail: field.takes("email"),
});
export interface App {
  readonly show: (mailWrong: boolean) => void;
}
const nothing = (): void => undefined;
const pageFor = (mailWrong: boolean): Filled =>
  fill(Page, "Join", {
    Reply: { value: "", onType: nothing },
    Mail: { value: "", onType: nothing, wrong: mailWrong },
  });
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageFor(false), {
  skin: bones,
  isPlain: root.hasAttribute("data-plain"),
});
const app: App = {
  show: (mailWrong) => playing.show(pageFor(mailWrong)),
};
Object.assign(window, { app });
