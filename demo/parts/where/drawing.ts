import { column, drawing, link, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Deck: screen.wide(390).high(844)({
    Nav: row.wraps({
      Way: row.many({
        Crumb: link("Harbour").example,
        Sign: text("›").at("left middle"),
      }),
      Here: text("Nordlys").example.at("left middle"),
    }),
    Heading: title("Nordlys").example,
    About: text("Wooden sloop at berth 4.").example,
    Inside: column.onlyIn("more")({
      Place: link("Cabin").example.many,
    }),
  }),
});
