// What this browser remembers of somebody's own view. Some keep nothing for some pages. Then it's as usual the next time.
const nameOf = (what: string): string => `quickdraw-${what}`;

export function remembered(what: string): string | null {
  try {
    return localStorage.getItem(nameOf(what));
  } catch {
    return null;
  }
}
export function remember(what: string, says: string): void {
  try {
    localStorage.setItem(nameOf(what), says);
  } catch {
    // Nobody misses anything until they come back.
  }
}
