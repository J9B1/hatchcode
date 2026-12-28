# Hatchcode

A pocket pet that hatches from barcodes. Scan anything in the cupboard and see what's inside.

<img src="docs/screenshot.png" width="260" alt="A small white owl pet on a green swirly LCD screen, with buttons for food, play, toilet, medicine and sleep">

- The same barcode always hatches the same-looking creature with the same name, but each egg has its own personality.
- Pets grow from egg to baby, kid, teen and adult.
- Feed them, play with them, clean up after them, and give them medicine when they're ill.
- Every body part has a rarity, and together they rate the pet from one to five stars.
- One pet is active at a time. The rest hibernate, fully paused.
- On a flip phone, fold it to look after your active pet on the cover screen.

## Install

Download the APK from [Releases](../../releases/latest) on an Android phone (Android 8 or newer) and open it. Android will ask you to allow installs from your browser.

From version 0.8 the app checks this page for a new version when it opens, and offers to install it.

The camera is only used to read barcodes, which happens on the phone. Pets are saved on the phone too.

This is an early version: the name may change, and updates may change what a barcode hatches into.

## Build

The game is plain HTML and JavaScript in `web/`. The Android app in `android/` is a thin wrapper that adds the camera reader and vibration.

- Play in a browser: `python -m http.server 8123 --directory web`, then open http://localhost:8123
- Run the tests: `node web/test.js`
- Build the app: open `android/` in Android Studio

The sound effects come from a licensed library, so they aren't in this repo. The game runs silently without them. If you own Universal Sound FX, `make_sounds.py` rebuilds them.
