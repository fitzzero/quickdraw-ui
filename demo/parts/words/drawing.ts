import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Boats: screen.wide(390).high(844)({
    Heading: title("Boats"),
    Filters: row.wraps({
      All: button("All"),
      Kind: button("Sails").example.many,
    }),
    Chosen: row.wraps.onlyIn("chosen")({
      Picked: button("Boats ✕").example.many,
    }),
    List: column.rest.scrolls({
      Boat: column.many({
        Name: title("Nordlys").example,
        Tags: row.wraps({
          Tag: text("Sails").example.many,
        }),
      }),
    }),
  }),
});
