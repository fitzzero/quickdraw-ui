// The app for lab.spec.ts with a part of each shape: a column at the side that a phone has in a drawer, a bar above the rest
// of the page, and a card that is only as high as its words. The column has a menu of its own.
import {
  button,
  column,
  drawing,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";

const app = drawing({
  Home: screen.row.wide(1280).high(800)({
    Side: column.wide(240)({
      Start: link("Start"),
      Me: button("Ada").at("bottom"),
      Menu: column.over("Home.Side").above("Home.Side.Me")({ Out: button("Sign out") }),
    }),
    Main: column.rest({
      Bar: row.high(60)({
        Where: title("Home").rest,
        Busy: text("One moment").onlyIn("busy"),
      }),
      Card: column.wide(300)({ Who: text("Ada Moss") }),
      News: text("Nothing is new here"),
    }),
  }),
  "Home phone": screen.wide(390).high(844)({
    Card: same("Home.Main.Card"),
    Drawer: column.over("Home phone").at("left")({ Side: same("Home.Side").rest }),
  }),
  Shop: screen.row.wide(1280).high(800)({
    Side: same("Home.Side"),
    Main: column.rest({ Bar: same("Home.Main.Bar"), Card: same("Home.Main.Card") }),
  }),
});
const element = document.getElementById("app") as HTMLElement;
location.hash = "#app/Side";
openLab(element, { drawings: { app } });
