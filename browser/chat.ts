// What stands beside our pages, for tests of the browser's real clipboard.
import { expect, type Page } from "playwright/test";

/** Another program with a field to type in, such as a chat. */
export class Chat {
  private readonly page: Page;
  private constructor(page: Page) {
    this.page = page;
  }
  static async open(beside: Page): Promise<Chat> {
    const page = await beside.context().newPage();
    await page.setContent("<textarea></textarea>");
    return new Chat(page);
  }
  private async focus(): Promise<void> {
    await this.page.bringToFront();
    await this.page.locator("textarea").click();
  }
  /** Copies this, as somebody does who has marked an answer. */
  async copy(text: string): Promise<void> {
    await this.page.locator("textarea").fill(text);
    await this.focus();
    await this.page.keyboard.press("ControlOrMeta+a");
    await this.page.keyboard.press("ControlOrMeta+c");
  }
  /** What comes when somebody pastes here. */
  async pasted(): Promise<string> {
    const field = this.page.locator("textarea");
    await field.fill("");
    await this.focus();
    await this.page.keyboard.press("ControlOrMeta+v");
    await expect(field).not.toHaveValue("");
    return field.inputValue();
  }
}
