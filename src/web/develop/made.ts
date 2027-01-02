// What `quickdraw-ui dev` and the pages that it sends have to say to each other. It's plain data, so both sides read it here.

/** What the program has made of an app, as far as a page needs to know that. */
export interface Made {
  /** Whatever changes, this does. */
  readonly id: string;
  /** Which document this is, when it's one of its own, and nothing for the pages of the app. */
  readonly of: string;
  /** The name of the app in package.json, so `dev` and `build` share the same keys in storage. */
  readonly app?: string;
  /** What a page can't begin without. When that is another one, it has to load anew. */
  readonly root: string;
  /** Where the code is that comes later, by the file that it begins with. */
  readonly later: Readonly<Record<string, string>>;
  /** What somebody has saved for this. */
  readonly saved: string;
  /** Why there's nothing newer, in one line. */
  readonly mistake?: string;
}
/** Where an open page waits for the next change, and with ".js" the script that does that. */
export const CHANGES = "/assets/changes";
/** The element in which a page finds what it was made of. */
export const MADE_ID = "quickdraw-ui-made";
