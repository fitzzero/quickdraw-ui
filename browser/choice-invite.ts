// Searchable 10,000-option single and multi-chip (`several`) Invite screen, `many`-row search choices,
// live drawing-change `stay()` harness, deterministic async `onSearch` race harness, dynamic `Add "…"`
// option, and look-dressed desktop closed choices for `choice-app.ts` and `choice.spec.ts`.
import { change } from "@fitzzero/quickdraw-ui/bones";
import {
  button,
  choice,
  column,
  drawing,
  each,
  fill,
  type Filled,
  type Option,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";

export const InviteDrawing = drawing({
  Invite: screen({
    Heading: title("Invite"),
    "Who label": text("Who comes along?").for("Who"),
    Who: choice("A name").takes("search"),
    "Who mistake": text("Pick somebody on the list.").for("Who").onlyIn("wrong"),
    "Guests label": text("Guests").for("Guests"),
    Guests: choice("Names").takes("search").several,
    "Venue label": text("Venue").for("Venue"),
    Venue: choice("Choose a venue"),
    Tasks: column.rest.scrolls({
      Task: row.many.high(48)({
        Duty: text.rest,
        "Assignee label": text("Boats assignee").example.for("Assignee"),
        Assignee: choice("Assign").takes("search").wide(160),
      }),
    }),
    Ask: button("Open dialog"),
    Save: button("Save"),
    Dialog: column.over("Invite").at("middle")({
      "Inside label": text("Co-host").for("Inside"),
      Inside: choice("Pick co-host").takes("search"),
      Close: button("Close"),
    }),
  }),
});

const { tree: ChangedInvite } = change(InviteDrawing, [
  { do: "set", box: "Invite.Heading", facts: { high: 48 } },
  {
    do: "add",
    into: "Invite",
    place: { before: "Who label" },
    box: { name: "Note", kind: "text", words: "Updated" },
  },
]) as unknown as { readonly tree: typeof InviteDrawing };

const plainBones = withoutNames(bones);

export const dressedChoicesSkin: Skin = {
  ...plainBones,
  options: { pad: 12 },
};

export const nightOnlyDressedSkin: Skin = {
  ...plainBones,
  ...(plainBones.dark && { dark: { ...plainBones.dark, options: { fill: 0x1e2230ff } } }),
};

type Id = string | number;

const NAMED_PEOPLE: readonly { readonly id: string; readonly says: string }[] = [
  { id: "ada", says: "Ada Lovelace" },
  { id: "elodie", says: "Élodie Laurent" },
  { id: "ben", says: "Benjamin" },
  { id: "cleo", says: "Cleopatra" },
  { id: "grace", says: "Grace Hopper" },
  { id: "katherine", says: "Katherine Johnson" },
  { id: "hedy", says: "Hedy Lamarr" },
];

export const PEOPLE_10K: readonly Option[] = [
  ...NAMED_PEOPLE,
  ...Array.from({ length: 10_000 - NAMED_PEOPLE.length }, (_, k) => ({
    id: `p-${k}`,
    says: `Person ${String(k).padStart(4, "0")}`,
  })),
];

const VENUES: readonly Option[] = [
  { id: "pier", says: "North Pier" },
  { id: "hall", says: "Boat Hall" },
  { id: "deck", says: "Sun Deck" },
];

export interface InviteState {
  readonly isInviteChanged: boolean;
  readonly who: Id | null;
  readonly whoWrong: string | boolean;
  readonly whoServer: boolean;
  readonly whoSyncSetOnSearch: boolean;
  readonly lastWhoQuery: string;
  readonly whoOptions: readonly Option[] | undefined;
  readonly allowCreate: boolean;
  readonly createQuery: string;
  readonly emptyWords: string | undefined;
  readonly waitingWords: string | undefined;
  readonly guests: readonly Id[];
  readonly guestsServer: boolean;
  readonly guestsOptions: readonly Option[] | undefined;
  readonly venue: Id | null;
  readonly venueMany: boolean;
  readonly inviteTasks: readonly string[];
  readonly assignees: Readonly<Record<string, Id>>;
  readonly cohost: Id | null;
  readonly dialogOpen: boolean;
}

export const startInviteState = (): InviteState => ({
  isInviteChanged: false,
  who: null,
  whoWrong: false,
  whoServer: false,
  whoSyncSetOnSearch: false,
  lastWhoQuery: "",
  whoOptions: PEOPLE_10K,
  allowCreate: false,
  createQuery: "",
  emptyWords: undefined,
  waitingWords: undefined,
  guests: [],
  guestsServer: false,
  guestsOptions: PEOPLE_10K,
  venue: null,
  venueMany: false,
  inviteTasks: [],
  assignees: {},
  cohost: null,
  dialogOpen: false,
});

interface PendingSearch {
  readonly query: string;
  readonly signal: AbortSignal;
}

export class SearchHarness {
  private readonly pendingWho = new Map<string, PendingSearch>();
  private readonly pendingGuests = new Map<string, PendingSearch>();
  private readonly abortedQueries: string[] = [];

  aborted(): readonly string[] {
    return this.abortedQueries.splice(0);
  }

  recordWho(query: string, signal: AbortSignal, hear: (what: string) => void): void {
    hear(`search-who ${JSON.stringify(query)}`);
    this.pendingWho.set(query, { query, signal });
    signal.addEventListener("abort", () => {
      this.abortedQueries.push(query);
    });
  }

  recordGuests(query: string, signal: AbortSignal, hear: (what: string) => void): void {
    hear(`search-guests ${JSON.stringify(query)}`);
    this.pendingGuests.set(query, { query, signal });
    signal.addEventListener("abort", () => {
      this.abortedQueries.push(`guests:${query}`);
    });
  }

  respondWho(
    query: string,
    items: readonly Option[] | undefined,
    set: Setter<InviteState> | undefined,
  ): boolean {
    const req = this.pendingWho.get(query);
    if (!req || req.signal.aborted) {
      return false;
    }
    set?.(() => ({ whoOptions: items }));
    return true;
  }

  respondGuests(
    query: string,
    items: readonly Option[] | undefined,
    set: Setter<InviteState> | undefined,
  ): boolean {
    const req = this.pendingGuests.get(query);
    if (!req || req.signal.aborted) {
      return false;
    }
    set?.(() => ({ guestsOptions: items }));
    return true;
  }
}

function optionsWithCreate(state: InviteState): readonly Option[] | undefined {
  const base = state.whoOptions;
  if (!state.allowCreate || !base) {
    return base;
  }
  const trimmed = state.createQuery.trim();
  if (trimmed === "") {
    return base.slice(0, 20);
  }
  const lower = trimmed.toLowerCase();
  const matches = base.filter((item) =>
    (typeof item === "object" ? item.says : String(item)).toLowerCase().includes(lower),
  );
  const exact = matches.some(
    (item) => (typeof item === "object" ? item.says : String(item)).toLowerCase() === lower,
  );
  return exact ? matches : [...matches, { id: `add:${trimmed}`, says: `Add "${trimmed}"` }];
}

function buildWhoValue(
  state: InviteState,
  set: Setter<InviteState>,
  harness: SearchHarness,
  hear: (what: string) => void,
) {
  const whoOnSearch = state.whoServer
    ? (q: string, sig: AbortSignal) => {
        if (state.whoSyncSetOnSearch) {
          set(() => ({ lastWhoQuery: q }));
        }
        harness.recordWho(q, sig, hear);
      }
    : state.allowCreate
      ? (q: string) => set(() => ({ createQuery: q }))
      : undefined;
  return {
    value: state.who,
    options: optionsWithCreate(state),
    wrong: state.whoWrong,
    empty: state.emptyWords,
    waiting: state.waitingWords,
    onSearch: whoOnSearch,
    onChoose: (next: Id) => {
      hear(`who ${JSON.stringify(next)}`);
      if (typeof next === "string" && next.startsWith("add:")) {
        const added = next.slice(4);
        set(() => ({
          who: next,
          createQuery: "",
          whoOptions: [{ id: next, says: added }, ...PEOPLE_10K],
        }));
      } else {
        set(() => ({ who: next }));
      }
    },
  };
}

export function showInvite(
  state: InviteState,
  set: Setter<InviteState>,
  harness: SearchHarness,
  hear: (what: string) => void,
): Filled {
  const write = (what: string, id: unknown): void => hear(`${what} ${JSON.stringify(id)}`);
  const guestsOnSearch = state.guestsServer
    ? (q: string, sig: AbortSignal) => harness.recordGuests(q, sig, hear)
    : undefined;
  const closeDialog = (): void => {
    hear("dialog-closed");
    set(() => ({ dialogOpen: false }));
  };
  return fill(state.isInviteChanged ? ChangedInvite : InviteDrawing, "Invite", {
    Who: buildWhoValue(state, set, harness, hear),
    Guests: {
      value: state.guests,
      options: state.guestsServer ? state.guestsOptions : PEOPLE_10K,
      onSearch: guestsOnSearch,
      onChoose: (next: readonly Id[]) => {
        write("guests", next);
        set(() => ({ guests: next }));
      },
    },
    Venue: {
      value: state.venue,
      options: state.venueMany ? NAMED_PEOPLE : VENUES,
      onChoose: (next: Id) => {
        write("venue", next);
        set(() => ({ venue: next }));
      },
    },
    Task: each(
      state.inviteTasks,
      (duty, assignees) => ({
        Duty: duty,
        "Assignee label": `${duty} assignee`,
        Assignee: {
          value: assignees[duty] ?? null,
          options: NAMED_PEOPLE,
          onChoose: (next: Id) => {
            write("assignee", [duty, next]);
            set((now) => ({ assignees: { ...now.assignees, [duty]: next } }));
          },
        },
      }),
      state.assignees,
    ),
    Ask: () => set(() => ({ dialogOpen: true })),
    Save: () => hear("saved"),
    Dialog: state.dialogOpen
      ? {
          Inside: {
            value: state.cohost,
            options: NAMED_PEOPLE,
            onChoose: (next: Id) => {
              write("cohost", next);
              set(() => ({ cohost: next }));
            },
          },
          Close: closeDialog,
          onClose: closeDialog,
        }
      : null,
  });
}
