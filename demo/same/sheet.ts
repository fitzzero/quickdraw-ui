// The style sheet of a page that gets compared: all sizes in it. Those for words that stand out come along, whether there are any or not.
import type { Page } from "#engine/page";
import { KIT } from "#marks-kit";
import { sizes } from "#twin/css";

export function sheetOf(page: Page): string {
  const [marks] = KIT.sheets(page, undefined, (rules) => rules);
  return `${sizes(page)}\n${marks}`;
}
