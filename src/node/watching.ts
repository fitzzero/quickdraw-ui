// Who has saved what. It watches folders and never single files, because many editors write a new file and put it in the place of the old
// one, and nobody would hear of that one again.
import { type FSWatcher, readdirSync, statSync, watch } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/** So often it looks whether a folder is back, in milliseconds. */
const PAUSE = 100;
/** What the disk writes as the time of a change can lie so far behind the clock, in milliseconds. */
const COARSE = 20;
const about = (path: string): ReturnType<typeof statSync> =>
  statSync(path, { throwIfNoEntry: false });
/** What the disk knows a folder by. One that is made anew can get the number of the one before it, but never its time of birth. */
const markOf = (folder: string): string | undefined => {
  const found = about(folder);
  return found?.isDirectory() ? `${found.ino} ${found.birthtimeMs}` : undefined;
};
/** A folder with everything in it, but for what is installed or made. */
function foldersIn(folder: string): readonly string[] {
  if (markOf(folder) === undefined) {
    return [];
  }
  const inside = readdirSync(folder, { withFileTypes: true }).filter(
    (one) => one.isDirectory() && !/^(?:\.|node_modules$|dist$)/.test(one.name),
  );
  return [folder, ...inside.flatMap(({ name }) => foldersIn(join(folder, name)))];
}
/** Whether something in here is newer than that moment. Nobody can set this time by hand, unlike the one that a file says of itself. */
const isNewer = (folder: string, moment: number): boolean =>
  [folder, ...readdirSync(folder).map((name) => join(folder, name))].some(
    (path) => Number(about(path)?.ctimeMs ?? 0) >= moment - COARSE,
  );

export class Watching {
  private readonly folder: string;
  private readonly saved: (file: string) => void;
  private readonly watched = new Map<string, FSWatcher>();
  private isOver = false;

  /** `saved` hears of each file, by its path from the app's folder. */
  constructor(folder: string, saved: (file: string) => void) {
    [this.folder, this.saved] = [folder, saved];
  }
  /**
   * Watches the app's folders, and those of all files that a build has read. What is installed stays as it is until the next start. When
   * somebody has saved something in a new one since the build has begun, one hears of that as well: `since` is that moment.
   */
  look(files: Iterable<string> = [], since = Number.POSITIVE_INFINITY): void {
    const theirs = [...files]
      .filter((file) => !file.includes("node_modules/"))
      .map((file) => dirname(resolve(this.folder, file)));
    const own = ["src", "public"].flatMap((name) => foldersIn(join(this.folder, name)));
    for (const one of new Set([this.folder, ...own, ...theirs])) {
      if (this.watch(one) && isNewer(one, since)) {
        this.tell(one);
      }
    }
  }
  private tell(path: string): void {
    this.saved(relative(this.folder, path).replaceAll("\\", "/"));
  }
  /** Says whether that's new. */
  private watch(folder: string): boolean {
    const mark = markOf(folder);
    if (this.isOver || this.watched.has(folder) || mark === undefined) {
      return false;
    }
    const watcher = watch(folder, (_, file) => {
      if (markOf(folder) === mark) {
        this.tell(join(folder, file ?? ""));
      } else {
        again();
      }
    });
    // The build of a package makes its folder anew, and it's gone for a moment. In another branch, it may never come back.
    const again = (): void => {
      watcher.close();
      if (this.watched.get(folder) === watcher) {
        this.watched.delete(folder);
        this.isBack(folder);
      }
    };
    watcher.on("error", again);
    this.watched.set(folder, watcher);
    return true;
  }
  private isBack(folder: string): void {
    if (this.watch(folder)) {
      this.tell(folder);
    } else if (!this.isOver && !this.watched.has(folder)) {
      setTimeout(() => this.isBack(folder), PAUSE).unref();
    }
  }
  close(): void {
    this.isOver = true;
    this.watched.forEach((one) => one.close());
  }
}
