---
paths:
  - "browser/**"
  - "scripts/waits.test.ts"
---

# Browser tests

- **A browser test waits for the thing itself, and never for a time.** On a busy machine, whatever takes 200 ms elsewhere isn't there yet, and then a job is red although nothing is broken. `browser/waits.ts` has what one waits for: `quiet`, `stops`, `wheel` and `focus`. Whoever says that nothing happens takes `nothingFor`, and `scripts/waits.test.ts` refuses all else.
- **A test compares a photo once it's on the screen.** Firefox hands a canvas on with the next real picture of its screen, and a test that has stopped the clock of a page doesn't wait for one. So a photo comes from `photoOf` (`browser/pictures.ts`), also the one that others are compared with. With `"layout.frame_rate": 10` in `browser/playwright.config.ts`, Firefox shows for certain who has forgotten that.
