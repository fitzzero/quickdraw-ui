import { column, drawing, link, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(390).high(844)({
    Main: column.rest.scrolls({
      Heading: title("Pier").example,
      Words: text("Ten boats are tied up tonight.").example,
    }),
    Nav: row({
      Pier: link("Pier").rest,
      Log: link("Log").rest,
      Map: link("Map").rest,
    }),
  }),
});
