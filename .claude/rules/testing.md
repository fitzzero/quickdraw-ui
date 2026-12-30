---
paths:
  - "browser/**"
  - "scripts/waits.test.ts"
---

# Browser tests

What a red job means, and how to repeat it, stands in [CONTRIBUTING.md](../../CONTRIBUTING.md). The part that a test is about has rules of its own: the table in [CLAUDE.md](../../CLAUDE.md) says where.

- **A test waits for the thing itself, and never for a time.** On a busy machine, whatever takes 200 ms elsewhere isn't there yet, and then a job is red although nothing is broken. `browser/waits.ts` has what one waits for, and `nothingFor` for whoever says that nothing happens. `scripts/waits.test.ts` refuses all else, and says what to write instead.
- **A test compares a photo once it's on the screen.** Firefox hands a canvas on with the next real picture of its screen, and a test that has stopped the clock of a page doesn't wait for one. So a photo comes from `photoOf` (`browser/pictures.ts`), also the one that others are compared with. Whoever puts `"layout.frame_rate": 10` into Firefox's settings in `browser/playwright.config.ts` for a moment sees for certain who has forgotten that.
