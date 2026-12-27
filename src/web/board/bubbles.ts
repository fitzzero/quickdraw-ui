// What the drawing says at its boxes, for whoever builds it one day. A remark is quiet: a small folded corner at its box,
// and a press on that reads it. Older boards can have a question there. It stands beside its box until somebody
// answers.
import type { ActiveNote } from "#board/beside";
import { nameIn } from "#bones/address";
import type { Follow } from "#web/board/act";
import { Bubble, nameOf } from "#web/board/bubble";
import { takeAway } from "#web/board/changes";
import { bringIntoSight } from "#web/board/commands";
import type { Field } from "#web/board/field";
import type { Panel } from "#web/board/panel";
import { Stands } from "#web/board/stands";
import type { Surface } from "#web/board/surface";

/** So long one can read remarks before they fold, in milliseconds: at least, and more for each letter. */
const [LONG, LETTER] = [4000, 50];
/** Whoever pulls the mouse further than this marks words, and doesn't press. */
const STILL = 5;

export class Bubbles {
  readonly element = document.createElement("div");
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly panel: Panel;
  private readonly stands: Stands;
  /** A screen reader says whatever comes in here. */
  private readonly news = document.createElement("div");
  /** By the address of the box. */
  private all: ReadonlyMap<string, Bubble> = new Map();
  private layout: readonly unknown[] = [];
  /** What was on the board when it was opened is there. Only what comes after that opens by itself. */
  private hasCome = false;

  constructor(surface: Surface, field: Field, panel: Panel, signs: readonly HTMLElement[]) {
    [this.surface, this.field, this.panel] = [surface, field, panel];
    this.stands = new Stands(surface, signs, () => this.place());
    const { element, news } = this;
    [element.className, news.className] = ["bubbles", "news"];
    news.setAttribute("role", "status");
    element.append(news);
    this.listen();
  }

  // --- what is there

  /** Something has been said, or something else on the board is different now. */
  check(): void {
    const { surface, field, panel, element, news, all: before } = this;
    const isInside = element.contains(panel.focused);
    const said = this.gather();
    // Each of them keeps its turn. But where somebody types comes first, and on a phone that's near the thumb.
    const turns = new Set([field.saying?.on ?? "", ...before.keys(), ...said.keys()]);
    this.all = new Map(
      [...turns].filter((on) => said.has(on)).map((on) => [on, before.get(on) ?? new Bubble()]),
    );
    const heard: ActiveNote[] = [];
    let isChanged = before.size !== this.all.size;
    for (const [on, one] of this.all) {
      const result = this.fill(one, on, said.get(on) ?? []);
      isChanged ||= result.isChanged;
      heard.push(...result.heard);
    }
    if (heard.length > 0) {
      news.textContent = heard
        .map((one) => `${nameOf(one)} at ${nameIn(one.on ?? "")}: ${one.says}`)
        .join("\n");
    }
    for (const [on, one] of before) {
      if (!said.has(on)) {
        isChanged = true;
        one.remove();
      }
    }
    this.hasCome ||= surface.strokes.hasCome;
    element.classList.toggle("looks", !surface.canDraw);
    const layout = [
      surface.copy.shown,
      surface.looks,
      ...surface.sheets.all.map((s) => s.place),
      ...surface.sentences.all.map((s) => s.rect),
    ];
    const isBoardOther =
      layout.length !== this.layout.length || layout.some((one, k) => one !== this.layout[k]);
    this.layout = layout;
    this.place(isChanged || isBoardOther);
    if (isInside && !panel.focused) {
      // The button that had the focus is gone, and the keys belong to the board again.
      panel.board.focus({ preventScroll: true });
    }
  }
  /** What there is at each box. */
  private gather(): ReadonlyMap<string, readonly ActiveNote[]> {
    const { surface, field } = this;
    const said = new Map<string, ActiveNote[]>();
    const asked = new Set<string>();
    if (field.saying) {
      said.set(field.saying.on, []);
    }
    for (const note of surface.copy.notes.values()) {
      const { on = "", at, asks } = note;
      // Everybody asks one thing at a time, and at each box there is one, too. The next one comes after that.
      const keys = asks ? [`by ${nameOf(note)}`, `at ${on}`] : [];
      if (!at && surface.has(on) && !keys.some((key) => asked.has(key))) {
        keys.forEach((key) => asked.add(key));
        said.set(on, [...(said.get(on) ?? []), note]);
      }
    }
    return said;
  }
  /** Says in this talk what there is now. Comes back with what is new, unless it's one's own. */
  private fill(
    one: Bubble,
    on: string,
    all: readonly ActiveNote[],
  ): { readonly heard: readonly ActiveNote[]; readonly isChanged: boolean } {
    const { hasCome, element } = this;
    const { canDraw } = this.surface;
    const { saying } = this.field;
    const before = one.said;
    const isTyped = saying?.on === on;
    const fresh = all.filter(
      ({ id, asks }) => (asks || hasCome) && !before.all.some((was) => was.id === id),
    );
    // Whoever has just typed something in there sees that for a moment. All else is quiet: what others say, and what
    // stands in the editor already.
    const isOwn = before.isTyped && fresh.some(({ asks, by }) => !asks && by === undefined);
    const isOpen = before.isOpen || isOwn;
    const isAnswer = isTyped ? saying.answers : canDraw && all.some(({ asks }) => asks);
    if (!one.element.isConnected) {
      element.append(one.element);
    }
    const isChanged = one.show({
      ...{ on, all, isOpen, isTyped },
      hint: isAnswer ? "Answer" : isTyped ? "Say something" : "",
    });
    if (isOwn || (before.isTyped && !isTyped)) {
      this.leave(one);
    }
    // Only the server says who it was. Without a name, it's one's own words.
    return { heard: fresh.filter(({ asks, by }) => asks && by !== undefined), isChanged };
  }
  /** Somebody has given a box another name, or moved it. Its talk goes along. */
  follow(to: Follow): void {
    this.all = new Map([...this.all].map(([on, one]) => [to(on), one]));
  }
  /** Brings all of them to their places. It's called with each picture. */
  place(isOther = false): void {
    const { field, all, panel, stands, surface, element } = this;
    // They look for free places as if it were the front, and that takes longer than all the rest. So from the side,
    // nobody sees them.
    const isAside = surface.camera !== undefined;
    element.classList.toggle("aside", isAside);
    if (all.size > 0 && !isAside) {
      const typed = field.saying && all.get(field.saying.on);
      const isLarger = typed?.type(field.element.value) === true;
      // They only go up for a keyboard when somebody types in one of them. Otherwise they'd be in the way there.
      const seen = typed ? panel.seen : Number.POSITIVE_INFINITY;
      stands.place([...all.values()], typed, seen, isOther || isLarger);
      if (typed) {
        field.placeIn(typed.slot);
      }
    }
  }

  // --- reading and folding

  private open(one: Bubble, isOpen: boolean): void {
    one.said = { ...one.said, isOpen };
    this.check();
  }
  /** From now on, one can read its remarks for a while. Nothing folds above somebody's own words. */
  private leave(one: Bubble): void {
    clearTimeout(one.timer);
    if (one.said.isOpen) {
      const long = LONG + LETTER * one.notes.reduce((sum, { says }) => sum + says.length, 0);
      one.timer = window.setTimeout(() => this.open(one, one.said.isTyped), long);
    }
  }

  // --- hands and keys

  private listen(): void {
    const { element, field, panel } = this;
    let from: readonly [x: number, y: number] | undefined;
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      then: (event: HTMLElementEventMap[K], one: Bubble, target: Element) => void,
    ): void =>
      element.addEventListener(
        name,
        (event) => {
          const target = event.target as Element;
          const one = [...this.all.values()].find((talk) => talk.element.contains(target));
          if (one) {
            then(event, one, target);
          }
        },
        { passive: false },
      );
    on("pointerdown", ({ pointerType, clientX, clientY }) => {
      from = pointerType === "mouse" ? [clientX, clientY] : undefined;
    });
    on("mousedown", (event, _, target) => {
      // The focus stays where it is. But one can mark words, unless somebody types.
      if (field.isOpen || !target.closest("p")) {
        event.preventDefault();
      }
    });
    on("click", ({ clientX, clientY, detail }, one, target) => {
      const far = from ? Math.hypot(clientX - from[0], clientY - from[1]) : 0;
      // A key presses as well, wherever the mouse is.
      if (far < STILL || detail === 0) {
        this.press(one, target);
      }
    });
    // Somebody looks at it. Until they go away, it stays as it is. But a mouse that only happens to lie there doesn't
    // read.
    on("pointermove", ({ pointerType }, one) => {
      if (pointerType !== "touch") {
        clearTimeout(one.timer);
      }
    });
    on("focusin", (_, one) => clearTimeout(one.timer));
    on("pointerout", (_, one) => this.leave(one));
    on("focusout", (_, one) => this.leave(one));
    on("wheel", (event, _, target) => {
      const said = target.closest(".said");
      if (event.ctrlKey || !said || said.scrollHeight === said.clientHeight) {
        // The board goes on moving, also with one of them below the mouse.
        event.preventDefault();
        panel.canvas.dispatchEvent(new WheelEvent("wheel", event));
      }
    });
  }
  private press(one: Bubble, target: Element): void {
    const { surface, field, panel, stands } = this;
    const { isTyped } = one.said;
    const crosses = [...one.element.querySelectorAll(".away")];
    const gone = one.notes[crosses.findIndex((cross) => cross.contains(target))];
    // As everywhere on the board, a press ends what somebody types. But not in the same bubble, unless what
    // they answer is gone.
    if (!isTyped || gone) {
      field.finish(!isTyped);
      panel.bars.close();
    }
    if (gone) {
      takeAway(surface, gone.id);
    } else if (target.closest(".remarks")) {
      this.open(one, !one.said.isOpen || isTyped);
      this.leave(one);
    } else if (target.closest(".at")) {
      bringIntoSight(surface, one.said.on, stands.low);
    } else if (surface.canDraw && one.question && !isTyped) {
      field.sayAt(one.said.on, one.question.id);
    }
  }
  close(): void {
    this.stands.close();
    this.all.forEach((one) => one.remove());
  }
}
