import { column, drawing, link, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Boats: screen.wide(1280).high(800)({
    Heading: title("Boats"),
    List: column.rest.scrolls({
      Boat: row.many({
        Name: text("Boat 1").example.rest,
        Berth: text("Pier 1").example,
      }),
    }),
    Nav: row.at("middle")({
      Before: link("‹").disabled.wide(56),
      Step: row.many({
        Gap: text("…").onlyIn("gap"),
        Page: link("1").example.wide(72),
      }),
      After: link("›").disabled.wide(56),
    }),
  }),

  "Boats phone": screen.wide(390).high(844)({
    Heading: title("Boats"),
    List: same("Boats.List"),
    Nav: row({
      Before: link("‹").disabled.wide(56),
      Where: text("4 of 20").example.rest,
      After: link("›").disabled.wide(56),
    }),
  }),
});
