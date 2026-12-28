// The upper end of the panel: which thread it is, whether it's done, and the ways out of it.
import { lineOf, MOST_TITLE } from "#board/says";
import type { Thread } from "#board/wire";
import { tell } from "#web/board/put";
import { BACK, CROSS, DONE } from "#web/board/thread-signs";

/** What somebody can do there. `isByHand` is false for a key. */
export interface Ways {
  readonly back: (isByHand: boolean) => void;
  readonly close: () => void;
  readonly rename: (title: string) => void;
  readonly finish: (isDone: boolean) => void;
}
export class ThreadHead {
  readonly element = document.createElement("div");
  private readonly name = document.createElement("h2");
  private readonly title = document.createElement("input");
  private readonly back = newButton("back", BACK);
  private readonly done = newButton("finish", DONE);
  private readonly shut = newButton("shut", CROSS);
  private readonly news = document.createElement("i");
  /** What the thread is called. */
  private called = "";
  private isDone = false;

  constructor(ways: Ways) {
    const { element, name, title, back, done, shut, news } = this;
    element.className = "tops";
    name.textContent = "Threads";
    title.className = "title";
    title.setAttribute("aria-label", "Title of this thread");
    [title.enterKeyHint, title.maxLength, title.dir] = ["done", MOST_TITLE, "auto"];
    shut.setAttribute("aria-label", "Close");
    back.append(news);
    element.append(back, name, title, done, shut);
    back.addEventListener("click", ({ detail }) => ways.back(detail > 0));
    shut.addEventListener("click", () => ways.close());
    done.addEventListener("click", () => ways.finish(!this.isDone));
    title.addEventListener("keydown", ({ key, isComposing }) => {
      if (key === "Escape") {
        title.value = this.called;
      } else if (key === "Enter" && !isComposing) {
        title.blur();
      }
    });
    title.addEventListener("blur", () => {
      const now = title.value.trim();
      if (now !== "" && now !== this.called) {
        ways.rename(now);
      } else {
        title.value = this.called;
      }
    });
  }
  /** Without a thread, it's the list of all. `news` are new words elsewhere. */
  show(thread: Thread | undefined, news: number, canChange: boolean): void {
    const { name, title, back, done } = this;
    this.called = thread ? lineOf(thread.title, thread.pins) : "";
    this.isDone = thread?.isDone === true;
    name.hidden = thread !== undefined;
    for (const one of [title, back, done]) {
      one.hidden = thread === undefined;
    }
    done.hidden ||= !canChange;
    title.readOnly = !canChange;
    if (!title.matches(":focus")) {
      [title.value, title.title] = [this.called, this.called];
    }
    done.setAttribute("aria-pressed", String(this.isDone));
    done.setAttribute("aria-label", "Done");
    done.title = this.isDone ? "It's done. Open it again" : "Done";
    tell(this.news, news > 0 ? `${news}` : "");
    back.setAttribute("aria-label", news > 0 ? `All threads, ${news} new` : "All threads");
  }
}
function newButton(className: string, sign: string): HTMLButtonElement {
  const button = document.createElement("button");
  [button.type, button.className, button.innerHTML] = ["button", className, sign];
  return button;
}
