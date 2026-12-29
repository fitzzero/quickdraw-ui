import {
  box,
  button,
  column,
  drawing,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(1440).high(900)({
    Head: row.high(44)({
      Place: title("Harbour").example,
      Verdict: button("2 things need a look").to("Looks"),
      Between: box.rest,
      Play: button("Play the day"),
      Ranges: row({ Range: button("24 h").example.many.to("Power") }),
    }),
    Body: row.rest({
      Left: column.wide(276)({
        Tile: button.column.many.rest.to("Power")({
          "Tile head": row({
            "Tile name": text("Power").example.rest,
            "Tile of": text("12.3 of 32 kW").example,
          }),
          "Tile now": title("38 %").example,
          "Tile parts": picture.high(5).onlyIn("a whole"),
          "Tile line": picture.rest,
        }),
      }),
      Stage: column.rest({
        "Stage words": row({
          Thing: button("Crane 4").example.many.placed,
          Plot: text("Pier").example.many.placed,
        }),
        Clock: title("02:15").example.at("middle").onlyIn("a day"),
        Air: box.rest,
        Played: picture.high(3).onlyIn("a day"),
        Caption: text("Floor is weight, height is power, empty floor is free").example.at("middle"),
      }),
      Right: column.wide(372)({
        Kinds: row({
          Kind: button.row.many({
            Dot: picture.wide(8).high(8).onlyIn("a kind"),
            "Kind name": text("Cranes").example,
          }),
        }),
        List: column.rest.scrolls({
          Work: button.row.many({
            Sign: picture.wide(4).high(26),
            What: column.rest({
              Name: text("Crane 4").example,
              About: text("lifts containers").example,
            }),
            Uses: column.wide(118)({
              Numbers: row({
                "Uses power": text("5.40").example.rest,
                Weighs: text("2.9 t").example,
              }),
              Meter: picture.high(4),
            }),
          }),
        }),
      }),
    }),
    Foot: row.high(56)({
      Around: column.many.rest({
        "Around name": text("Lighthouse").example,
        "Around says": text("9 % · 26 %").example,
      }),
      Wide: button("On a wall").to("Wall"),
    }),
    Looks: column.wide(470).over("Harbour").at("middle")({
      "Looks head": title("What needs a look"),
      Look: row.many({ "Look says": text("The ice house hasn't answered").example.rest }),
      Done: button("Close"),
    }),
  }),
  Power: screen.wide(1440).high(900)({
    "Power head": row.high(44)({
      Back: button("Back").to("Harbour"),
      Which: title("Power of the harbour").example,
      "Which says": text("The last 24 hours, by what used it").example.rest,
      "Power ranges": row({ "Power range": button("24 h").example.many }),
      Front: button("Front"),
    }),
    "Power body": row.rest({
      "Power stage": column.rest({
        "Power words": row({
          Lane: button("Cranes").example.many.placed,
          Mark: text("18:00").example.many.placed,
        }),
        "Power air": box.rest,
      }),
      Reads: column.wide(300)({
        When: title("02:15").example,
        "How much": text("11.4 of 32 kW").example,
        Whole: picture.high(6).onlyIn("a sum"),
        Parts: column.rest.scrolls({
          Part: row.many({
            "Part sign": picture.wide(4).high(26),
            "Part what": column.rest({
              "Part name": text("Cranes").example,
              "Part about": text("3 of them").example,
            }),
            "Part uses": column.wide(92)({
              "Part now": text("7.1").example.at("right"),
              "Part meter": picture.high(4),
            }),
          }),
        }),
        Ring: picture.high(220).onlyIn("a sum"),
      }),
    }),
    Hint: text(
      "Move to read a moment, and turn the wheel to look closer. Press a lane twice to go into it. F turns the chart to its front, Escape goes back.",
    ).at("middle"),
  }),
  Wall: screen.wide(1440).high(900)({
    "Wall head": row.high(44)({
      "Wall time": title("19:00").example,
      "Wall says": text("38 % · 23.6 t").example.rest,
      "Wall looks": text("2 things need a look").example,
      "Wall back": button("Back").to("Harbour"),
    }),
    "Wall stage": column.rest({
      "Wall words": row({
        "Wall thing": button("Crane 4").example.many.placed,
        "Wall plot": text("Pier").example.many.placed,
      }),
      "Wall air": box.rest,
    }),
  }),
  "Harbour phone": screen.wide(390).high(844)({
    "Head phone": row({
      "Place phone": title("Harbour").example.rest,
      "Play phone": button("Play the day"),
    }),
    "Tiles phone": row.high(118)({
      "Tile phone": button.column.many.rest.to("Power phone")({
        "Tile name phone": text("Power").example,
        "Tile now phone": title("38 %").example,
        "Tile line phone": picture.rest,
      }),
    }),
    "Stage phone": column.high(270)({
      "Words phone": row({
        "Thing phone": button("Crane 4").example.many.placed,
        "Plot phone": text("Pier").example.many.placed,
      }),
      "Clock phone": title("02:15").example.at("middle").onlyIn("a day"),
      "Air phone": box.rest,
    }),
    "List phone": column.rest.scrolls({
      "Work phone": row.many({
        "Sign phone": picture.wide(4).high(26),
        "What phone": column.rest({
          "Name phone": text("Crane 4").example,
          "About phone": text("lifts containers").example,
        }),
        "Uses phone": text("5.40 kW").example,
      }),
    }),
    "Looks phone": column.over("Harbour phone").at("middle")({
      "Looks head phone": title("What needs a look"),
      "Look phone": row.many({
        "Look says phone": text("The ice house hasn't answered").example.rest,
      }),
      "Done phone": button("Close"),
    }),
  }),
  "Power phone": screen.wide(390).high(844)({
    "Power head phone": row({
      "Back phone": button("Back").to("Harbour phone"),
      "Which phone": title("Power of the harbour").example.rest,
      "Front phone": button("Depth"),
    }),
    "When phone": row({
      "At phone": title("02:15").example.rest,
      "Much phone": text("11.4 of 32 kW").example,
    }),
    "Power stage phone": column.rest({
      "Power words phone": row({
        "Lane phone": button("Cranes").example.many.placed,
        "Lane mark phone": text("18:00").example.many.placed,
      }),
      "Power air phone": box.rest,
    }),
    "Ranges phone": row({ "Range phone": button("24 h").example.many.rest }),
  }),
});
