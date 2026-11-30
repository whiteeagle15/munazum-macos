# Publishing Munazum to the iOS App Store

The mobile app is **local-first**: it stores all data on the phone and works fully
offline, syncing with the desktop app when both are on the same Wi-Fi. That matters
for App Review — the app is useful on its own (guideline 4.2), with desktop sync as
a bonus feature.

The app's web code is `../resources/mobile.html` (one file, shared with the
QR/web version). This folder wraps it in a native iOS shell with Capacitor.

---

## What you need (one-time)

1. **Apple Developer Program** — enroll at https://developer.apple.com/programs/
   with your Apple ID. Costs **$99/year**. (Claude can't do this part — it's your
   identity and payment.)
2. **A Mac OR GitHub** — iOS apps must be built on macOS. No Mac? Use GitHub's
   free macOS runners: push this repo to GitHub and use the included workflow
   (`.github-workflows-ios.yml` → move to `.github/workflows/ios.yml`).
3. **App Store Connect API key** — App Store Connect → Users and Access →
   Integrations → App Store Connect API → generate a key with **App Manager**
   role. Save the Key ID, Issuer ID, and the downloaded `.p8` file.

## Steps

### 1. Create the app record
- appstoreconnect.apple.com → My Apps → **+** → New App
- Platform iOS · Name **Munazum** · Bundle ID **com.munazum.app** (register it
  first at developer.apple.com → Identifiers) · SKU `munazum-ios`

### 2. Build the iOS project
On a Mac (or in the GitHub workflow):
```bash
cd mobile-app
npm install
npm run ios:init        # copies mobile.html into www/ and scaffolds ios/
npx cap open ios        # opens Xcode
```
In Xcode: select the **App** target → Signing & Capabilities → check
**Automatically manage signing** → pick your team. Set the app icon by dragging
`appstore-assets/icon-1024.png` into Assets → AppIcon (Xcode 15 accepts a single
1024 icon).

### 3. Test on your own iPhone first
Plug in your iPhone → select it as the run target → **Run**. (Free even before
the paid account, with a 7-day certificate.)

### 4. Archive & upload
Xcode → Product → **Archive** → Distribute App → **App Store Connect** → Upload.
Or via the GitHub workflow once its secrets are set (`ASC_KEY_ID`,
`ASC_ISSUER_ID`, `ASC_KEY_P8`).

### 5. TestFlight
The build appears in App Store Connect → TestFlight in ~15 min. Install
TestFlight on your iPhone and test the real thing.

### 6. Fill the listing & submit
- Screenshots: run in Simulator (iPhone 15 Pro Max + iPhone SE) → Cmd+S.
  Need 6.7" and 6.1" sets.
- Description, keywords, support URL.
- **Privacy**: select **"Data Not Collected"** — Munazum stores everything
  on-device and syncs only to the user's own computer over their own Wi-Fi.
  You still need a privacy policy URL: host `PRIVACY.md` anywhere public
  (GitHub Pages/gist is fine).
- **App Review notes**: mention "Works fully offline; optional sync connects to
  the user's own desktop app on their local network — no server of ours."
- Submit for review. First review typically takes 1–3 days.

## Sync pairing in the native app
The QR flow opens Safari, so in the native app pair manually once:
**More → Sync** → enter the desktop address (shown in desktop Settings → Mobile
app) and the pairing key. Everything else is identical.

## Updating the app later
Edit `../resources/mobile.html` (one file = desktop-served web app AND the
native app), then `npm run ios:sync`, bump the version in Xcode, Archive, upload.
