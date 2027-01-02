import { expect, it } from "vitest";
import { type Needed, needs } from "#bones/needs";
import { readText } from "#bones/text";
import {
  box,
  button,
  choice,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  same,
  screen,
  slider,
  text,
  tick,
  title,
  toggle,
} from "#draw/index";

const chats = drawing({
  Chats: screen({
    Title: title("Your chats"),
    New: button("New").to("Ask", "opens"),
    List: column({
      Chat: row.many.to("Phone")({ Name: text, Online: picture.onlyIn("online") }),
      Failed: column.onlyIn("failed")({ Why: text, New: button }),
    }),
    Ask: column.over("Chats")({ Topic: field("Chat title") }),
    Saved: text("Saved").over("Chats"),
    Offline: text("Offline").over("Chats").onlyIn("offline"),
  }),
  Phone: screen({
    Top: same("Chats.New"),
    Rows: same("Chats.List").rest,
    Path: link,
    Space: box,
    Small: same("Splash"),
  }),
  Splash: screen.to("Chats", "after a moment"),
});

/** What a box needs, in one line, with what is inside its object. */
function say({ key, own, states, isMaybe, isOptional, group, inside }: Needed): string {
  const more = [isMaybe ? "maybe" : [], isOptional ? "optional" : []].flat();
  const about = [group ?? [], own, states.map((state) => `is ${state}`), more];
  const all = [about.flat().join(" "), ...inside.map(say)].filter(Boolean);
  return `${key}(${all.join(", ")})`;
}

it("knows what code has to give to each box of a screen", () => {
  expect(needs(chats, "Chats").inside.map(say)).toEqual([
    "New(onPress)",
    "List(is failed)",
    "Chat(rows onPress is online, Name(says), Online(maybe optional))",
    "Why(says maybe)",
    "List.Failed.New(onPress says maybe)",
    "Ask(on top, Topic(value onType))",
    "Saved(on top)",
    "Offline(on top maybe optional)",
  ]);
  expect(needs(chats, "Phone").inside.map(say)).toEqual([
    "Top(part onPress)",
    "Rows(part is failed, Chat(rows onPress is online, Name(says), Online(maybe optional)), Why(says maybe), New(onPress says maybe))",
    "Path(to says)",
    "Small(part onPress)",
  ]);
});

it("asks for the real words where the drawing only has an example", () => {
  const team = drawing({
    Team: screen({
      Name: title("Dragons").example,
      Count: text("12 people").example,
      Send: button("Send 3 files").example,
      Off: button("Send 3 files").example.disabled,
      Path: link("Ada").example,
      Search: field("Search in 12 chats").example,
      Mute: toggle("Mute Ada").example,
      List: column({
        Member: row.many({
          Who: text("Ada").example,
          Role: text("Warden").example,
          Drop: button("×"),
        }),
        Hint: text("Nobody but Ada").example.onlyIn("alone"),
      }),
      Fixed: text("Everybody here can write."),
    }),
    Phone: screen({ Who: same("Team.Name"), List: same("Team.List") }),
  });
  expect(needs(team, "Team").inside.map(say)).toEqual([
    "Name(says)",
    "Count(says)",
    "Send(onPress says)",
    "Off(says)",
    "Path(to says)",
    "Search(value onType says)",
    "Mute(on onToggle says)",
    "List(is alone)",
    "Member(rows, Who(says), Role(says), Drop(onPress))",
    "Hint(says maybe)",
  ]);
  expect(needs(team, "Phone").inside.map(say)).toEqual([
    "Who(part says)",
    "List(part is alone, Member(rows, Who(says), Role(says), Drop(onPress)), Hint(says maybe))",
  ]);
});

it("asks for the same, however high somebody draws a field", () => {
  const notes = drawing({
    Notes: screen({
      One: field("One"),
      Six: field("Six").lines(6),
      Grows: field("Grows").linesUpTo(5),
      High: field("High").high(200),
      Rest: field("Rest").rest,
    }),
  });
  expect(needs(notes, "Notes").inside.map(say)).toEqual(
    ["One", "Six", "Grows", "High", "Rest"].map((name) => `${name}(value onType)`),
  );
});

it("asks for no words of a field that a text names, and says for which ones the drawing knows what can be wrong", () => {
  const join = drawing({
    Join: screen({
      "Email label": text("E-mail address").for("Email"),
      Email: field.takes("email"),
      "Email mistake": text.for("Email").onlyIn("wrong"),
      // Without any text, somebody has to say what it's for.
      Code: field.takes("code"),
      News: toggle,
      "News label": text.for("News"),
      Friends: row.many({
        Name: field("Ada"),
        Mistake: text("Too long").for("Name").onlyIn("wrong"),
      }),
    }),
    Phone: screen({ Email: same("Join.Email") }),
  });
  const found = needs(join, "Join");
  expect(found.inside.map(say)).toEqual([
    "Email(value onType)",
    "Code(value onType says)",
    "News(on onToggle)",
    // The words of a label are words like any other. Those of a mistake come with what is wrong, beside the value.
    "News label(says)",
    "Friends(rows, Name(value onType))",
  ]);
  const wrongIn = (all: readonly Needed[]): readonly string[] =>
    all.flatMap(({ key, canBeWrong, inside }) => [
      ...(canBeWrong ? [key] : []),
      ...wrongIn(inside),
    ]);
  expect(wrongIn(found.inside)).toEqual(["Email", "Name"]);
  // Nothing on that page says what can be wrong.
  expect(wrongIn(needs(join, "Phone").inside)).toEqual([]);
});

it("finds the label and mistake of a page's field when its part has the same name", () => {
  const page = drawing({
    Join: screen({
      "Mail label": text("E-mail").for("Mail"),
      Mail: same("Mail"),
      "Mail mistake": text("No").for("Mail").onlyIn("wrong"),
    }),
    Mail: field.takes("email"),
  });
  const join = needs(page, "Join");
  expect(join.inside.map(say)).toEqual(["Mail(part value onType)"]);
  expect(join.inside[0]?.canBeWrong).toBe(true);
  const part = needs(page, "Mail");
  expect(say(part)).toBe("Mail(value onType says)");
  expect(part.canBeWrong).toBeUndefined();
});

it("asks what there is to choose from, what is chosen, and whom to tell", () => {
  const order = drawing({
    Order: screen({
      "Size label": text("Shirt size").for("Size"),
      Size: choice("Choose a size"),
      "Size mistake": text("None of these is left").for("Size").onlyIn("wrong"),
      Color: choice,
      // The label says what it's for, so nobody has to say it once more.
      "Role label": text("Role").for("Role"),
      Role: choice,
      Country: choice("Austria").example,
      Who: choice("A name").takes("search"),
      Guests: choice.takes("search").several,
      Tags: choice.several,
      Dead: choice("Nothing to choose").disabled,
      Shirt: row.many({ Fit: choice("Fit") }),
    }),
    Phone: screen({ Size: same("Order.Size") }),
  });
  const found = needs(order, "Order");
  expect(found.inside.map(say)).toEqual([
    "Size(value options onChoose)",
    "Color(value options onChoose says)",
    "Role(value options onChoose)",
    "Country(value options onChoose says)",
    "Who(value options onChoose)",
    "Guests(value options onChoose says)",
    "Tags(value options onChoose)",
    "Dead(optional)",
    "Shirt(rows, Fit(value options onChoose))",
  ]);
  const keys = found.inside.flatMap(({ key, canBeWrong }) => (canBeWrong ? [key] : []));
  expect(keys).toEqual(["Size"]);
  expect(needs(order, "Phone").inside.map(say)).toEqual(["Size(part value options onChoose)"]);
});

it("asks which number a slider has, and whom to tell, and only for words when nothing says what it's for", () => {
  const sound = drawing({
    Sound: screen({
      "Loud label": text("Loudness").for("Loud"),
      Loud: slider,
      "Loud mistake": text("That's too loud").for("Loud").onlyIn("wrong"),
      // Its name says it as well.
      Brightness: slider.wide(200),
      Slider: slider,
      "Slider 2": slider,
      "Warmth label": text.for("Slider 2"),
      Dead: slider.disabled,
      Lamp: row.many({ Name: text, Light: slider.rest }),
    }),
    Phone: screen({ Loud: same("Sound.Loud") }),
  });
  const found = needs(sound, "Sound");
  expect(found.inside.map(say)).toEqual([
    "Loud(value onChoose)",
    "Brightness(value onChoose)",
    "Slider(value onChoose says)",
    "Slider 2(value onChoose)",
    "Warmth label(says)",
    "Dead(optional)",
    "Lamp(rows, Name(says), Light(value onChoose))",
  ]);
  const keys = found.inside.flatMap(({ key, canBeWrong }) => (canBeWrong ? [key] : []));
  expect(keys).toEqual(["Loud"]);
  expect(needs(sound, "Phone").inside.map(say)).toEqual(["Loud(part value onChoose)"]);
});

it("asks who gets the files that somebody gives, and never what stands in such a field", () => {
  const boat = drawing({
    Boat: screen({
      "Photo label": text("A photo of your boat").for("Photo"),
      Photo: field("Choose a picture, or drop one here").takes("picture").high(120),
      "Photo mistake": text("That's too large").for("Photo").onlyIn("wrong"),
      Papers: field.takes("files"),
      Plan: field("plan.pdf").takes("files").example,
      Closed: field("Nobody can add any").takes("files").disabled,
      Sailor: row.many({ Pass: field("Passport").takes("picture") }),
    }),
    Phone: screen({ Photo: same("Boat.Photo") }),
  });
  const found = needs(boat, "Boat");
  expect(found.inside.map(say)).toEqual([
    "Photo(onFiles)",
    "Papers(onFiles says)",
    "Plan(onFiles says)",
    "Closed(optional)",
    "Sailor(rows, Pass(onFiles))",
  ]);
  const keys = found.inside.flatMap(({ key, canBeWrong }) => (canBeWrong ? [key] : []));
  expect(keys).toEqual(["Photo"]);
  expect(needs(boat, "Phone").inside.map(say)).toEqual(["Photo(part onFiles)"]);
});

it("asks for the state in which a part is there, also where that is used again", () => {
  const game = drawing({
    Desk: screen({
      World: column.onlyIn("playing")({ Score: text }),
      Failed: text("It didn't load.").onlyIn("failed"),
    }),
    Phone: screen({ World: same("Desk.World"), Failed: same("Desk.Failed") }),
    // It says another state itself, so that one counts.
    Watch: screen({ World: same("Desk.World").onlyIn("watching") }),
    // A part of a part, from the first that says one.
    Wall: screen({ One: same("Phone.World"), Two: column({ Three: same("Watch.World") }) }),
  });
  const all = (screenName: string): string => say(needs(game, screenName));
  expect(all("Desk")).toBe("Desk(is playing is failed, Score(says maybe))");
  expect(all("Phone")).toBe("Phone(is playing is failed, World(part maybe, Score(says)))");
  expect(all("Watch")).toBe("Watch(is watching, World(part maybe, Score(says)))");
  expect(all("Wall")).toBe(
    "Wall(is playing, One(part maybe, Score(says)), Two(is watching), Three(part maybe, Score(says)))",
  );
});

it("asks whether a borrowed dialog is there, and for the rows of a borrowed list", () => {
  const chat = drawing({
    Desk: screen({
      Row: row.many({ Who: text }),
      Confirm: column.over("Desk")({ Question: title("Sure?"), Yes: button("Yes") }),
      Saved: text("Saved").over("Desk"),
    }),
    Phone: screen({
      Row: same("Desk.Row"),
      Confirm: same("Desk.Confirm"),
      Saved: same("Desk.Saved").onlyIn("saved"),
    }),
    // A part of a part has it from there, too.
    Watch: screen({ Confirm: same("Phone.Confirm"), Saved: same("Phone.Saved") }),
  });
  expect(needs(chat, "Phone").inside.map(say)).toEqual([
    ...["Row(rows, Who(says))", "Confirm(on top, Yes(onPress))", "Saved(on top maybe optional)"],
  ]);
  expect(say(needs(chat, "Watch"))).toBe(
    "Watch(is saved, Confirm(on top, Yes(onPress)), Saved(on top maybe optional))",
  );
});

it("knows what can show a picture that code gives, and asks nobody for one", () => {
  const team = drawing({
    Team: screen({
      Logo: picture,
      Way: picture.to("Team"),
      Frame: picture.column({ Play: button("Play") }),
      Member: row.many({ Face: picture, Who: text }),
      Pair: row({ Left: picture, Right: picture }),
      Stamp: button("Stamp").row({ Seal: picture }),
      Photo: picture.many,
      Hint: row.over("Team").onlyIn("new")({ Sign: picture }),
      Toast: row.over("Team")({ Mark: picture }),
    }),
    Phone: screen({ Again: same("Team.Logo"), Two: same("Team.Pair"), Three: same("Team.Stamp") }),
  });
  expect(needs(team, "Team").inside.map(say)).toEqual([
    "Logo(optional)",
    "Way(onPress)",
    "Play(onPress)",
    "Member(rows, Face(optional), Who(says))",
    "Left(optional)",
    "Right(optional)",
    "Stamp(onPress)",
    "Seal(optional)",
    "Photo(rows)",
    "Hint(on top maybe optional, Sign(optional))",
    "Toast(on top, Mark(optional))",
  ]);
  expect(needs(team, "Phone").inside.map(say)).toEqual([
    "Again(part optional)",
    "Two(part optional, Left(optional), Right(optional))",
    "Three(part onPress, Seal(optional))",
  ]);
});

it("lets no picture take a name away from a box that needs something", () => {
  const team = drawing({
    Team: screen({
      Head: row({ Face: picture, Save: picture }),
      Body: row({ Face: picture, Save: button("Save") }),
      Menu: button("Menu"),
      End: picture,
      Foot: row({ Menu: button("Menu"), End: button("End") }),
    }),
  });
  // Two boxes are called "End", and code has always given the button its press by that name. The picture stays a cross.
  expect(needs(team, "Team").inside.map(say)).toEqual([
    ...["Head.Face(optional)", "Head.Save(optional)", "Body.Face(optional)", "Save(onPress)"],
    ...["Menu(onPress)", "Foot.Menu(onPress)", "End(onPress)"],
  ]);
});

it("tells where a box is and what it is, also when it repeats another one", () => {
  const [top] = needs(chats, "Phone").inside;
  expect(top?.entry.path).toBe("Phone.Top");
  expect(top?.box.kind).toBe("button");
});

it("works it out once a tree, for a screen, a row or a part", () => {
  expect(needs(chats, "Phone")).toBe(needs(chats, "Phone"));
  expect(say(needs(chats, "Chat"))).toBe(
    "Chat(rows onPress is online, Name(says), Online(maybe optional))",
  );
  expect(say(needs(chats, "Chats"))).toMatch(/^Chats\(is offline, /);
  // Nobody presses a whole page.
  expect(say(needs(chats, "Splash"))).toBe("Splash()");
});

it("asks for no more than one page can show, however often its parts repeat others", () => {
  // Each part shows the next one eight times. All of that together would be 37,449 boxes.
  const parts = [1, 2, 3, 4, 5].flatMap((level) => [
    `Part ${level}`,
    ...Array.from({ length: 8 }, (_, k) => `  Show ${k}: same as Part ${level + 1}`),
  ]);
  const { tree, wrong } = readText([...parts, "Part 6", "  Go: button"].join("\n"));
  expect(wrong).toEqual([]);
  const countOf = ({ inside }: Needed): number =>
    inside.reduce((sum, one) => sum + countOf(one), 1);
  const count = countOf(needs(tree, "Part 1"));
  expect(count).toBeGreaterThan(10_000);
  expect(count).toBeLessThanOrEqual(20_001);
});

it("asks for the right values on open choices and ticks, and only for words when a name says nothing", () => {
  const form = drawing({
    Booking: screen({
      Size: choice("Small", "Medium", "Large").row,
      Extras: choice("Bag", "Tag").column.several,
      "Choice 2": choice.row,
      Packed: tick("Packed"),
      "Tick 2": tick,
      "Terms label": text("Accept terms").for("Terms"),
      Terms: tick,
    }),
  });
  expect(needs(form, "Booking").inside.map(say)).toEqual([
    "Size(value options onChoose)",
    "Extras(value options onChoose)",
    "Choice 2(value options onChoose says)",
    "Packed(on onToggle)",
    "Tick 2(on onToggle says)",
    "Terms(on onToggle)",
  ]);
});

it("works out 3,000 chained nested parts and picture chains without stack overflow", () => {
  const chain = (leaf: string): string =>
    [
      "Home: screen",
      "  In: same as Part0",
      ...Array.from(
        { length: 3000 },
        (_, k) => `Part${k}\n  ${k < 2999 ? `In: same as Part${k + 1}` : leaf}`,
      ),
    ].join("\n");

  const withButton = readText(chain('Go: button "Go"'));
  expect(withButton.wrong).toEqual([]);
  const buttonNeeds = needs(withButton.tree, "Home");
  let depth = 0;
  let cur: Needed | undefined = buttonNeeds;
  while (cur?.inside.length === 1) {
    cur = cur.inside[0];
    depth += 1;
  }
  expect(depth).toBe(3001);
  expect(cur?.key).toBe("Go");
  expect(cur?.own).toEqual(["onPress"]);
  expect(buttonNeeds.inside[0]?.isOptional).toBe(false);

  const withPicture = readText(chain("Pic: picture"));
  expect(withPicture.wrong).toEqual([]);
  const pictureNeeds = needs(withPicture.tree, "Home");
  let picDepth = 0;
  let picCur: Needed | undefined = pictureNeeds;
  while (picCur?.inside.length === 1) {
    picCur = picCur.inside[0];
    expect(picCur?.isOptional).toBe(true);
    picDepth += 1;
  }
  expect(picDepth).toBe(3001);
  expect(picCur?.key).toBe("Pic");

  const aliasText = [
    "Home: screen",
    "  Go: same as Part0",
    ...Array.from({ length: 2999 }, (_, k) => `Part${k}: same as Part${k + 1}`),
    'Part2999: button "Go"',
  ].join("\n");
  const aliases = readText(aliasText);
  expect(aliases.wrong).toEqual([]);
  expect(say(needs(aliases.tree, "Home"))).toBe("Home(Go(part onPress))");
});
