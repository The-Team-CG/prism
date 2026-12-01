/**
 * jsdom has no `matchMedia`. Overlays ask it whether the screen is wide (ADR-0012), so DOM tests get one that answers
 * `min-width`/`max-width` queries from the window size (1024 px by default: desktop). Tests that need a phone replace
 * `window.matchMedia` themselves.
 */
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string): MediaQueryList => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const width = window.innerWidth;
    // Only width queries are answered; anything else (reduced motion, colour scheme) is the browser default: no match.
    const matches = Boolean(min || max) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return {
      matches, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
      dispatchEvent: () => false,
    };
  };
}
