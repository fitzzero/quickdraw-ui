// Somebody who has an app open while somebody else writes it, with `quickdraw-ui dev` and the app's own server behind that.
import { type Locator, type Page, test as base } from "playwright/test";
import { Copy, GOING } from "./develop-copy";
import { Theirs } from "./develop-theirs";

/** What Chrome and Firefox say about a name that nobody has, and what Safari does. */
export const NOBODY = "(nobody is not defined|Can't find variable: nobody)";

/** Somebody who has the app open in a browser. */
export class Reader {
  readonly page: Page;
  /** So often this tab has loaded a whole document. */
  loads = 0;
  /** What nobody has caught, and all that the browser says about the page. */
  readonly mistakes: string[] = [];
  readonly told: string[] = [];
  constructor(page: Page) {
    this.page = page;
    page.on("request", (request) => {
      this.loads += Number(request.isNavigationRequest());
    });
    page.on("pageerror", ({ message }) => this.mistakes.push(message));
    page.on("console", (message) => {
      // None of these is about the page: what a graphics card in software says of itself, a word for Android's keyboard that Safari
      // doesn't know, and what Firefox thinks of somebody who goes from one port of this computer to another.
      if (!/WebGL|GPU stall|GL Driver|interactive-widget|bounce tracker/.test(message.text())) {
        this.told.push(`${message.type()}: ${message.text()}`);
      }
    });
  }
  /** What is wrong in the code, in one line above the page. */
  get line(): Locator {
    return this.page.getByRole("alert");
  }
  link(name: string): Locator {
    return this.page.getByRole("link", { name, exact: true });
  }
  button(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }
  title(name: string): Locator {
    return this.page.getByRole("heading", { name, exact: true });
  }
  field(name: string): Locator {
    return this.page.getByRole("textbox", { name, exact: true });
  }
}

interface Running {
  readonly copy: Copy;
  readonly theirs: Theirs;
}
/** All tests of a worker share one copy, because it takes a while to start. */
export const test = base.extend<Running & { reader: Reader }, { running: Running }>({
  running: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright reads out of this what a fixture needs.
    async ({}, give) => {
      const [copy, theirs] = [new Copy(GOING), new Theirs()];
      try {
        await theirs.start();
        await copy.start(theirs.address);
        await give({ copy, theirs });
      } finally {
        theirs.stop();
        await copy.end();
      }
    },
    { scope: "worker", timeout: 120_000 },
  ],
  copy: async ({ running: { copy } }, give) => {
    await give(copy);
    await copy.takeBack();
  },
  theirs: ({ running: { theirs } }, give) => give(theirs),
  reader: ({ page }, give) => give(new Reader(page)),
});
