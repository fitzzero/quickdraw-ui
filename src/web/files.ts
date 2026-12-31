// Files that somebody gives to a field: chosen in the window that a browser opens for that, taken with the camera of a phone, or dropped.
// Code gets them once, and after that the field is as empty as before. What becomes of them, the app says.
import type { Point } from "#web/dressed";
import type { Given } from "#web/links";

/** What this needs of the hands. */
interface Hands {
  /** The mouse is here now, on this element or on nothing. While somebody drags something, no browser says so. */
  readonly rest: (place: Point | null, element: Element | null) => void;
  /** Somebody has done something with this element, and code hears of it. */
  readonly use: (element: Element, tell: (given: Given) => void) => void;
}

export class Giving {
  private readonly hands: Hands;
  /** What somebody carries is beside all fields of this page, as this event says. */
  private beside: DragEvent | undefined;
  constructor(root: HTMLElement, hands: Hands, signal: AbortSignal) {
    this.hands = hands;
    for (const name of ["dragover", "dragleave", "drop"] as const) {
      root.addEventListener(name, (event) => this.drag(event), { signal });
    }
  }

  /** Something else stands in this field now. Says whether it's one for files. */
  hear(field: EventTarget | null): boolean {
    const isIt = takesFiles(field);
    if (isIt) {
      const files = [...(field.files ?? [])];
      // Otherwise, a browser would say nothing when somebody chooses the same one again, such as after a try that has failed.
      field.value = "";
      this.give(field, files);
    }
    return isIt;
  }
  /** Somebody drags files over the page, or drops them. The field below them looks as if the mouse were on it. */
  private drag(event: DragEvent): void {
    const { target, type, dataTransfer, clientX, clientY } = event;
    if (!dataTransfer?.types.includes("Files")) {
      return;
    }
    const field = takesFiles(target) && !target.disabled ? target : null;
    const isOver = field !== null && type === "dragover";
    this.hands.rest(isOver ? [clientX, clientY] : null, isOver ? field : null);
    if (!field) {
      this.beside = event;
      // An app can take files elsewhere on its page. Whoever comes to the window only now is the last to hear of it.
      window.addEventListener(type as "drop", this.stop, { once: true });
      return;
    }
    event.preventDefault();
    dataTransfer.dropEffect = "copy";
    if (type === "drop") {
      this.give(field, droppedIn(dataTransfer));
    }
  }
  /** Nobody takes these. A browser would leave the page to show the file, and all that somebody has typed there would be gone. */
  private readonly stop = (event: DragEvent): void => {
    if (event === this.beside && !event.defaultPrevented) {
      event.preventDefault();
      (event.dataTransfer as DataTransfer).dropEffect = "none";
    }
  };
  /**
   * Only what the field asks for. A browser goes by that in its own window, but somebody can still choose any other file there, and it takes
   * whatever they drop.
   */
  private give(field: HTMLInputElement, files: readonly File[]): void {
    const all = field.accept === "" ? files : files.filter(isPicture);
    if (all.length > 0) {
      this.hands.use(field, ({ onFiles, several }) =>
        onFiles?.(several === true ? all : all.slice(0, 1)),
      );
    }
  }
}

const takesFiles = (element: unknown): element is HTMLInputElement =>
  element instanceof HTMLInputElement && element.type === "file";
/** For a browser, a folder is a file as well, but nobody could read anything in it. */
const droppedIn = ({ items }: DataTransfer): readonly File[] =>
  [...items].flatMap((one) => (one.webkitGetAsEntry()?.isDirectory ? [] : (one.getAsFile() ?? [])));
/** Not every computer knows what a picture from a phone or a camera is. Then only the end of its name says so. */
const PICTURE = /\.(avif|bmp|dng|gif|hei[cf]s?|jfif|jpe?g|jxl|png|svg|tiff?|webp)$/i;
const isPicture = ({ name, type }: File): boolean =>
  type === "" ? PICTURE.test(name) : type.startsWith("image/");
