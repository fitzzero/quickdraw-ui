// The app for lab.spec.ts: drawings, and a function that gives each of them a look.
import { column, drawing, same, screen, service, text } from "@fitzzero/quickdraw-ui/draw";
import { bones, inked, ink } from "@fitzzero/quickdraw-ui/skin";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";

const Zoo = drawing({
  Zoo: screen({
    Lion: text("Roar").onlyIn("awake"),
    Zzz: text("Zzz").onlyIn("asleep"),
  }),
});
const Shop = drawing({ Shop: screen({ Open: text("Open") }) });
const Back = drawing({
  Api: service.column({ Login: same("Login") }),
  Login: column({
    In: text("Signed in").onlyIn("signed in"),
    Out: text("Signed out").onlyIn("signed out"),
  }),
});
const asked: string[] = [];
const lab = openLab(document.getElementById("app") as HTMLElement, {
  drawings: { zoo: Zoo, shop: Shop, back: Back },
  skins: {
    Own: (name) => {
      asked.push(name);
      return name === "zoo" ? inked(ink("green")) : bones;
    },
  },
  home: "/home",
});
Object.assign(window, { asked, lab });
