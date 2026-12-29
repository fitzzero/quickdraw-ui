// Where somebody was on each page that they have tried: how far everything was scrolled, and what had the focus. Whoever
// comes back finds it like that, also when somebody else has given the boxes other names meanwhile.
import type { Follow } from "#twin/trial";
import type { PagePlace } from "#web/place";

type Name = PagePlace["views"][number]["box"];
const called = ([address, ...rows]: Name, to: Follow): Name => [to(address), ...rows];
function moved({ focus, views }: PagePlace, to: Follow): PagePlace {
  return {
    ...(focus && { focus: called(focus, to) }),
    views: views.map(({ box, by, sees }) => ({
      ...{ box: called(box, to), by },
      sees: sees.map(([name, from]) => [called(name, to), from] as const),
    })),
  };
}

export class Places {
  /** By the name of the page. */
  private all = new Map<string, PagePlace>();
  keep(page: string, place: PagePlace): void {
    this.all.set(page, place);
  }
  on(page: string): PagePlace | undefined {
    return this.all.get(page);
  }
  /** Somebody has changed the drawing. */
  follow(to: Follow): void {
    this.all = new Map([...this.all].map(([page, place]) => [to(page), moved(place, to)]));
  }
}
