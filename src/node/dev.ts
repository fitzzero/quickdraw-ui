// `quickdraw-ui dev`: it shows an app while somebody writes it, and brings each change to the page that is open.
import { AppNow, hearsWith } from "#node/app-now";
import { behind } from "#node/behind";
import { Develop } from "#node/develop";
import type { Esbuild } from "#node/esbuild";
import { isHere, listen } from "#node/listening";
import { MOMENT } from "#node/live";
import { Watching } from "#node/watching";

/** From now on, each change is in a build as soon as nobody has saved anything for a moment. One line says how that went. */
function follow(app: AppNow, folder: string): void {
  let timer: NodeJS.Timeout | undefined;
  /** When the first of these was saved. */
  let begun: number | undefined;
  let before: string | undefined;
  const bring = async (): Promise<void> => {
    const [since, at] = [Date.now(), begun ?? performance.now()];
    const isFirst = begun === undefined;
    begun = undefined;
    const { isOpen } = app.live;
    await app.live.now();
    const { last, mistake, saved } = app.live;
    if (mistake !== undefined && mistake !== before) {
      console.error(mistake);
    } else if (mistake === undefined && !isFirst) {
      const took = Math.round(performance.now() - at);
      console.log(`${saved}: ${isOpen ? "on the page" : "ready"} after ${took} ms`);
    }
    before = mistake;
    watching.look([...(last?.own.inputs ?? []), ...(last?.packages.inputs ?? [])], since);
  };
  const soon = (): void => {
    begun ??= performance.now();
    clearTimeout(timer);
    timer = setTimeout(() => void bring().catch(console.error), MOMENT);
  };
  const watching = new Watching(folder, (file) => {
    if (app.saved(file)) {
      soon();
    }
  });
  watching.look();
  void bring().catch(console.error);
}
export interface Developing {
  readonly esbuild: Esbuild;
  readonly folder: string;
  readonly version: string;
  /** The app's own server. */
  readonly server: URL | undefined;
  readonly port: number | undefined;
  readonly isForAll: boolean;
}
export async function develop(asked: Developing): Promise<void> {
  const { esbuild, folder, version } = asked;
  const app = new AppNow({ esbuild, folder, environment: process.env });
  const hears = hearsWith(esbuild);
  const theirs = asked.server && behind(asked.server);
  const own = new Develop({ app, hears: () => hears, folder, behind: theirs });
  const { host = "", port = "" } = asked.server ?? {};
  const { addresses } = await listen(
    { ...asked, theirs: isHere(host) ? Number(port || 80) : undefined },
    { answer: (request, response) => own.answer(request, response), open: theirs?.open },
  );
  console.log(`quickdraw-ui ${version} shows the app at ${addresses.join(" and ")}`);
  follow(app, folder);
}
