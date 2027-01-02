import {
  box,
  button,
  choice,
  column,
  drawing,
  field,
  link,
  row,
  screen,
  slider,
  text,
  tick,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Settings: screen.wide(390).high(844)({
    Tabs: row({
      Mine: button("Mine").on,
      Team: button("Team"),
      Bills: button("Bills").disabled,
    }),
    Sounds: title("Sounds"),
    Mute: toggle("Mute").on,
    Loud: toggle("Louder at night"),
    Buzz: toggle("Buzz").on.disabled,
    Blink: toggle("Blink").disabled,
    Name: row({
      Hint: text("For owners only"),
      Team: field("Team name").rest.disabled,
    }),
    About: field("A few words about you").lines(2),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    Berth: choice("Choose a berth").disabled,
    Open: row({
      Fit: choice("Slim", "Loose").row,
      Extras: choice("Bag", "Tag").row.several,
    }),
    Ticks: row({
      Packed: tick("Packed").on,
      Terms: tick("Terms"),
      Locked: tick("Locked").on.disabled,
    }),
    Rest: box.rest,
    Menu: row({
      Home: link("Home"),
      You: link("You").on,
      Shop: link("Shop").disabled,
    }),
  }),

  Away: screen.wide(390).high(844)({
    Heading: title("While you're away"),
    Row: row({
      Column: column.rest({
        "From label": text("From").for("From"),
        From: field("Choose a day").takes("date"),
      }),
      "Column 2": column.rest({
        "To label": text("To").for("To"),
        To: field("Choose a day").takes("date"),
      }),
    }),
    "To mistake": text("That's before you leave.").for("To").onlyIn("wrong"),
    "Quiet label": text("When does your day end?").for("Quiet"),
    Quiet: field("Choose a time").takes("time"),
    "Ink label": text("Your color in the calendar").for("Ink"),
    Ink: field("Choose a color").takes("color"),
    "Born label": text("Your birthday").for("Born"),
    Born: field("Nobody else sees it").takes("birthday"),
    Closed: row({
      Since: field("Here since").takes("date").rest.disabled,
      Team: field("Team color").takes("color").rest.disabled,
    }),
    Rest: box.rest,
    Save: button("Save"),
  }),

  Boat: screen.wide(390).high(844)({
    Heading: title("Your boat"),
    "Photo label": text("Photo").for("Photo"),
    Photo: field("Choose a picture, or drop one here").takes("picture").high(120),
    "Photo mistake": text("That's larger than 10 MB.").for("Photo").onlyIn("wrong"),
    "Papers label": text("Papers").for("Papers"),
    Papers: field("Add files").takes("files"),
    "Pass label": text("Passport").for("Pass"),
    Pass: field("Only the captain adds one").takes("picture").disabled,
    Rest: box.rest,
    Save: button("Save"),
  }),

  Evening: screen.wide(390).high(844)({
    Heading: title("A quiet evening"),
    "Loud label": text("Loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("The neighbors are asleep.").for("Loud").onlyIn("wrong"),
    "Lights label": text("How bright each lamp is"),
    Lamps: column({
      Lamp: row.many({
        Name: text("Kitchen").example.wide(110),
        Bright: slider.rest,
      }),
    }),
    "Warmth label": text("Warmth, once the stove is lit").for("Warmth"),
    Warmth: slider.disabled,
    Rest: box.rest,
    Save: button("Save"),
  }),

  Invite: screen.wide(390).high(844)({
    Heading: title("Invite"),
    "Who label": text("Who comes along?").for("Who"),
    Who: choice("A name").takes("search"),
    "Who mistake": text("Pick somebody on the list.").for("Who").onlyIn("wrong"),
    "Guests label": text("Guests").for("Guests"),
    Guests: choice("Names").takes("search").several,
    Rest: box.rest,
    Save: button("Save"),
  }),
});
