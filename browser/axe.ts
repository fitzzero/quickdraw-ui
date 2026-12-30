// Looks for what is wrong with a page for whoever can't see it. It asks about the HTML, and that is the same in all browsers.
import { createRequire } from "node:module";
import type { Page } from "playwright/test";

export interface Axe {
  readonly run: (
    where: Element | null,
    how: object,
  ) => Promise<{
    readonly violations: readonly {
      readonly id: string;
      readonly nodes: readonly { readonly html: string; readonly failureSummary?: string }[];
    }[];
  }>;
}
/** Which part of a page is its menu, and which its main part, not every page of ours says yet. */
export const HOW = { resultTypes: ["violations"], rules: { region: { enabled: false } } } as const;
/** From now on, the window has it as `axe`. */
export const bringAxe = (page: Page): Promise<unknown> =>
  page.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
/** All that is wrong with a page right now: which rule it breaks, and where. */
export const wrongOn = (page: Page): Promise<readonly string[]> =>
  page.evaluate(async (how) => {
    const { axe } = window as unknown as { readonly axe: Axe };
    const { violations } = await axe.run(document.body, how);
    return violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`));
  }, HOW);
