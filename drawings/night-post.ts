import {
  column,
  database,
  drawing,
  external,
  files,
  job,
  queue,
  service,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  "Reader app": external.to("Gate", "calls"),
  Gate: service
    .to("Ombra", "hands over a new letter")
    .to("Tessel", "asks where a letter is")
    .to("Harrow", "hands over a new letter while Ombra is down"),
  Mill: column({
    Ombra: service.to("Parrow", "writes").to("Dray", "sends the sealed letter"),
    Tessel: service.to("Parrow", "reads").to("Skein", "reads"),
    Vint: service.many
      .to("Cask", "writes the scan")
      .to("Fennick", "has it printed")
      .to("Quern", "sends a lost letter"),
    Dray: queue.to("Vint", "sends"),
    Loom: job.to("Skein", "writes the count"),
  }),
  Vault: column({
    Parrow: database,
    Skein: database,
    Cask: files,
  }),
  Harrow: service,
  Quern: queue.to("Loom", "starts"),
  Fennick: external,
});
