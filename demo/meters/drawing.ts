import {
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
  "Rain barrels": screen.wide(390).high(844)({
    Head: row.high(56)({
      Title: title("Rain barrels").rest,
      Ask: button("About").to("About them", "opens"),
    }),
    Rain: column({
      Today: row({
        When: text("Rain today").example.rest,
        "How much": text("12 mm").example,
      }),
      Hours: picture.high(88),
    }),
    Barrels: column.rest.scrolls({
      Barrel: row.many.high(56)({
        Where: text("Behind the shed").example.rest,
        Level: picture.wide(120).high(10).at("right middle"),
        Full: text("62 %").example.wide(48).at("right middle"),
      }),
    }),
    "About them": column.wide(300).over("Rain barrels").at("middle")({
      What: title("About the barrels"),
      Why: text("The fullest one stands on top. Take your water from there."),
      Close: button("Close").to("About them", "closes"),
    }),
  }),
});
