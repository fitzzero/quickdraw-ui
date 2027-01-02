import { button, column, drawing, link, screen, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Files: screen.wide(390).high(844)({
    Heading: title("Files"),
    Tree: column.rest.scrolls({
      Group: column.many({
        "Open group": button("Harbour").example.at("left").to("Folder", "unfolds"),
        Folder: column.many.onlyIn("open")({
          "Open folder": button("North pier").example.at("left").to("Topic", "unfolds"),
          Topic: column.many.onlyIn("open")({
            "Open topic": button("Nordlys").example.at("left").to("File", "unfolds"),
            File: link("Deck plan").example.many.onlyIn("open"),
          }),
        }),
      }),
    }),
  }),
});
