# Captur

Vue 3 photobooth for web and kiosk.

    npm install
    cp .env.example .env    # optional
    npm run dev             # http://localhost:5173 (camera needs localhost or HTTPS)

Without `VITE_API_BASE` the app runs in demo mode: payment is simulated and the phone QR is off.
With it, run `npm run api` (development server) and confirm a payment with
`curl -X POST http://localhost:8787/payments/<id>/confirm`.

## Structure

    captur/
    ├─ index.html               Google Fonts
    ├─ tailwind.config.js       colour and type tokens
    ├─ public/frames/           optional transparent PNG overlays
    ├─ server/booth-api.mjs     development backend
    └─ src/
       ├─ App.vue, main.ts, style.css (screen and print CSS)
       ├─ config/booth.ts       tiers, prices, layouts, colourways, filters
       ├─ types/photobooth.ts
       ├─ stores/booth.ts       Pinia session, take quota, retake deadline
       ├─ services/             backend.ts (payment, upload), storage.ts (IndexedDB)
       ├─ composables/usePhotobooth.ts
       └─ components/           LandingHero, PricingQrisModal, FramePicker,
                                PhotoBoothStudio, FinishingStudio

## Rules as implemented
- Every retake, one photo or all four, costs one take. Deluxe has 4 takes, not unlimited.
- The 60 s window opens after the first take, runs on wall-clock time and survives reload.
- A retake started before 00:00 is allowed to finish.
- A failed capture does not use a take.

## Kiosk setup
- Launch: `chrome --kiosk --kiosk-printing https://captur.nefer.id` (prints without a dialog to the default printer).
- Set the printer's default paper to the size you sell, borderless. The browser cannot switch printer trays,
  so a booth selling both 2x6 and 4x6 usually uses a 4x6 dye-sub with `VITE_STRIP_PRINT_MODE=double`.
- DSLR: connect through an HDMI capture card and pick it in the camera list.

## Before taking real money
- Connect a QRIS provider on your server. Confirm payment from its signed webhook and set prices server-side.
- The browser enforces take and print limits, which is fine for a supervised kiosk but not tamper-proof online.
- The staff PIN is shipped in the client bundle: a deterrent only.
- The browser cannot tell whether paper came out or the print dialog was cancelled.
- Serve softcopies over HTTPS with expiring links, and tell guests how long photos are kept.
- Offline: an open booth keeps working in demo/free mode, but reloading needs the server. Add a service
  worker and self-host the fonts if it must cold-start offline.
