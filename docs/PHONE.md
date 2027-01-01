# On a phone, and on Cloudflare

## Touch controls

They appear only on devices without a mouse (`src/state/device.ts`; add `?touch` to the address to see them on a computer). `src/ui/Touch.tsx` draws them and writes to `Input.touch`, so the game itself knows nothing about thumbs.

- Left thumb: the stick begins wherever it lands. Past the ring is running.
- Right thumb: slide anywhere to look. Sliding that begins on a button also turns the view.
- Strike, Heavy, Guard, Dodge, Jump, Crouch, Drink, Hold (stay on one enemy). Stone takes the place of Hold while crouched. Act and Wrath appear when they can be used. Weapons are tapped at the top right.
- Bow: hold Shoot, slide to aim, let go to loose.
- The page asks to be held sideways. Android fills the screen and turns by itself at the first tap, and again after another app was open. iPhones do not allow that: Share, Add to Home Screen gives the whole screen.

## Lighter files

`npm run phone` writes half-size pictures of every heavy file to `public/phone/` (git ignores it, since the official models are among them). Phones load those and start on the "Phone" graphics setting.

## Keeping it smooth

The person found the first phone version slow (2027-01-01). What changed, all only on phones and in `LITE` and `phone` of `src/config/quality.ts`:

- Ground and stone read about a fifth of the texture samples (`solidLite`, `groundLite` in `src/render/world/materials.ts`).
- One lamp follows the nearest fire instead of five. Shadows are redrawn every second frame and cover 17 m each way instead of 24.
- Distant pieces stop at 115 to 120 m, inside the fog. Less grass.
- One pixel for each point of the screen, where it was 1.25 each way: 36 % fewer pixels.
- Below 48 frames a second it steps its own sharpness down (100, 85, 72, 60 %) and takes the last step back if it bought nothing (`settle` in `src/game.ts`).

Measured with a software renderer at the same size, so only the proportion means anything: a frame took 1138, 1185 and 1244 ms in three places before, and 788, 733 and 718 now, without counting the fewer pixels.

## Putting it on Cloudflare

`npm run web -- kingdoms-of-ash-web.zip` builds the site, leaves out files that are never shown, checks that no lent music and no file over 25 MB is in it, and makes the zip.

In the Cloudflare dashboard: Workers & Pages, Create application, Get started, Drag and drop your files. Name it `kingdoms-of-ash`, drop the zip, deploy. To update, open the same project and upload the new zip, so the address stays the same.

**Anyone with a public link can download the models inside it**, as with any game in a browser. `_headers` asks search engines not to list the site.

## Not verified

No real phone has run it yet: frame rate, heat and memory are unknown. Everything was tested in Chromium at phone size.
