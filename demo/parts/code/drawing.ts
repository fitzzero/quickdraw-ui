import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Guide: screen.wide(390).high(844)({
    Heading: title("Start it"),
    Intro: text("Install the package and start the page."),
    Sample: column({
      Bar: row({
        File: text("Terminal").example.rest,
        Copy: button("Copy").at("right middle"),
      }),
      Lines: row.scrolls({
        Line: text("npm install @fitzzero/quickdraw-ui esbuild").example,
      }),
    }),
    Next: text("It opens the page in your browser."),
  }),
});
