// When a window goes to another screen with more or fewer pixels, Safari and Firefox say so through `matchMedia`,
// and Chrome also says so on `screen`. While a page prints, `matchMedia` changes without `devicePixelRatio`.
export function onDensity(then: () => void, signal: AbortSignal): void {
  let density = window.devicePixelRatio;
  let media: MediaQueryList | undefined;
  const check = (): void => {
    if (signal.aborted) {
      return;
    }
    const now = window.devicePixelRatio;
    watch();
    if (now !== density) {
      density = now;
      then();
    }
  };
  const watch = (): void => {
    media?.removeEventListener("change", check);
    media = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    media.addEventListener("change", check, { once: true, signal });
  };
  watch();
  (window.screen as unknown as Partial<EventTarget> | undefined)?.addEventListener?.(
    "change",
    check,
    { signal },
  );
}
