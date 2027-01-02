import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  History: screen.wide(390).high(844)({
    Head: row({
      Heading: title("North pier").rest,
      Add: button("Gate closed"),
    }),
    Log: column.rest.scrolls({
      Event: row.many({
        When: text("14:20").example.at("top"),
        What: column.rest({
          Title: title("Nordlys tied up").example,
          About: text("Berth 4, two nights.").example,
        }),
      }),
    }),
  }),
});
