// The app for lab.spec.ts: two drawings, and a function that gives each of them a look.
import { drawing, screen, text } from "@fitzzero/quickdraw-ui/draw";
import { bones, inked, ink } from "@fitzzero/quickdraw-ui/skin";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";

const Zoo = drawing({
  Zoo: screen({
    Lion: text("Roar").onlyIn("awake"),
    Zzz: text("Zzz").onlyIn("asleep"),
  }),
});
const Shop = drawing({ Shop: screen({ Open: text("Open") }) });
const asked: string[] = [];
const lab = openLab(document.getElementById("app") as HTMLElement, {
  drawings: { zoo: Zoo, shop: Shop },
  skins: {
    Own: (name) => {
      asked.push(name);
      return name === "zoo" ? inked(ink("green")) : bones;
    },
  },
  home: "/home",
});
Object.assign(window, { asked, lab });
