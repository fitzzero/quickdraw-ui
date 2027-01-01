// All that a table, a choice and a slider need, for a page whose drawing has no words that bring it. It comes through the same doors as
// in an app, so the tests of such a page try these as well.
import { bringChoices } from "@fitzzero/quickdraw-ui/draw/choice";
import { bringSliders } from "@fitzzero/quickdraw-ui/draw/slider";
import { bringTables } from "@fitzzero/quickdraw-ui/draw/table";

export function bringAll(): void {
  bringTables();
  bringChoices();
  bringSliders();
}
