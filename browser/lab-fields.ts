// The app for lab.spec.ts with two fields that are the same part, each with words for what is wrong with it.
import { drawing, field, same, screen, text } from "@fitzzero/quickdraw-ui/draw";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";

const app = drawing({
  Join: screen.wide(390).high(320)({
    "Post label": text("Where we write to you").for("Post"),
    Post: same("Mail"),
    "Post mistake": text("No post gets there").for("Post").onlyIn("wrong"),
    "Reply label": text("Where you answer from").for("Reply"),
    Reply: same("Mail"),
    "Reply mistake": text("Nobody can answer that").for("Reply").onlyIn("wrong"),
  }),
  Mail: field("you@example.com").takes("email"),
});
const element = document.getElementById("app") as HTMLElement;
location.hash = "#app/Join";
openLab(element, { drawings: { app } });
