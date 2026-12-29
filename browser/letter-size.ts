// Somebody has set how large all letters are in their browser. Here, a test does that for them.
import type { Page } from "playwright/test";

/** What a browser has when nobody has said anything, in pixels. */
export const USUAL = 16;

/**
 * Chrome can be told while it runs. For the others, whoever asks for the size of all letters gets it from here: before any code
 * comes, that's the page itself, and then a box beside it that nobody sees. All words have sizes of their own.
 */
export async function setLetters(page: Page, size: number): Promise<void> {
  if (page.context().browser()?.browserType().name() === "chromium") {
    const client = await page.context().newCDPSession(page);
    await client.send("Page.setFontSizes", { fontSizes: { standard: size, fixed: size } });
  } else {
    const content = `.qd>[class^=b],[style*="width: 1em"]{font-size:${size}px!important}`;
    await page.addStyleTag({ content });
  }
}
