// A page that somebody tries while its drawing changes. Tests do that by hand, through `tried` in the console.
import { redraw } from "./redrawn";

Object.assign(window, { tried: { redraw } });
