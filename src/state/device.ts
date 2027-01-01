/** A phone or tablet: fingers only. `?touch` in the address shows the same on a computer, for testing. */
export const PHONE = typeof window !== 'undefined' && (!!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches || /[?&]touch\b/.test(location.search));

/** Small copies of the heavy files (scripts/phone-files.mjs), for phones. Where there is none, the full one is used. */
const SMALL = /^(models\/private\/.+\.glb|models\/guardian[^/]*\.glb|textures\/.+\.webp)$/;
export async function fetchAsset(url: string): Promise<Response> {
  if (PHONE && SMALL.test(url)) { const r = await fetch(`phone/${url}`).catch(() => null); if (r?.ok && !r.headers.get('content-type')?.includes('text/html')) return r; }
  return fetch(url);
}

type Turning = ScreenOrientation & { lock?: (o: string) => Promise<void> };
/** Fills the screen and turns it sideways, where the browser allows it. Must run inside a tap. iPhones refuse; there the page asks the player to turn the phone. */
export function fillScreen() {
  if (!PHONE || document.fullscreenElement) return; const el = document.documentElement, turn = () => void (screen.orientation as Turning | undefined)?.lock?.('landscape').catch(() => undefined);
  if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(turn).catch(() => undefined);
}
