// Opens what an app wants to show: a page as it is, or a screen with a state of its own.
import { open, type Opened, type Screen } from "#engine/screen";
import type { Filled } from "#web/playing";

export type { Opened, Screen } from "#engine/screen";

/** What it gets is called whenever the state has changed. */
export type Begin = (onChange: () => void) => Opened;

/** A page without a state of its own is a screen that always shows the same. */
export const begin =
  <S extends object>(page: Filled | Screen<S>): Begin =>
  (onChange) =>
    "start" in page ? steady(open(page, onChange)) : { show: () => page, close: () => undefined };

/**
 * An app's own `show` can fail, for example when its server says something that it didn't expect. That may cost what it
 * would show then, but not the page: this goes on with what it has shown last, and with the next state it shows that.
 */
function steady({ show, close }: Opened): Opened {
  let last: Filled | undefined;
  return {
    show: () => {
      try {
        last = show();
      } catch (error) {
        // Whoever has begun with that hears of it themselves.
        if (!last) {
          throw error;
        }
        reportError(error);
      }
      return last;
    },
    close,
  };
}
