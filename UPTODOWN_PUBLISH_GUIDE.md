# Publishing **Auction Masters – The Cricket Boss** on Uptodown

Your app is configured as an installable, store-compliant Progressive Web App (PWA) with:
- Full `manifest.webmanifest` (`id`, `name`, `short_name`: `CricketBoss`, `display: standalone`, `categories: ["games", "sports"]`)
- Store-ready icons in `public/` (`pwa-192x192.png`, `pwa-512x512.png`, padded `pwa-maskable-512x512.png`, `apple-touch-icon.png`, `favicon.png`)
- Workbox offline caching (`vite-plugin-pwa`) for Offline Mode gameplay
- Zero dangerous Android permissions required

## Step 1: Host / Publish Your Live HTTPS URL
Uptodown requires an Android **`.apk`** or **`.aab`** signed with your own keystore. Wrapping this PWA into an Android Trusted Web Activity (TWA) points to your live HTTPS app URL:
`https://ais-pre-urkskkkxgnnwo2nlayzlyz-507072937937.asia-east1.run.app`

> **Tip:** Both **Live Multiplayer Rooms** and **AI Voice Audio** connect to this hosted server. **Offline Mode** works cleanly from cache.

## Step 2: Build a Signed Android APK (Choose One)

### Option A — Easiest (No Android Studio Needed): PWABuilder
1. Open **https://www.pwabuilder.com/**
2. Enter your live HTTPS URL and click **Start**.
3. Confirm the **Manifest**, **Service Worker**, and **Icons** report green checks.
4. Click **Package for stores → Android → Generate Package**:
   - **Package ID:** `com.auctionmasters.cricketboss`
   - **App name:** `Auction Masters – The Cricket Boss`
   - **Short name:** `CricketBoss`
   - **Version:** `1.0.0` (versionCode `1`)
   - **Signing key:** Create new keystore (save the `.keystore` file & password safely for future updates!)
5. Download the ZIP — inside you will find the **signed `.apk`** ready to upload to Uptodown.

### Option B — Command Line: Bubblewrap
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://ais-pre-urkskkkxgnnwo2nlayzlyz-507072937937.asia-east1.run.app/manifest.webmanifest
bubblewrap build
```
Output: `app-release-signed.apk`

## Step 3: Upload to Uptodown Developer Console
1. Register / sign in at **https://en.uptodown.com/developers**
2. Click **Add new app** and upload your signed `.apk` (and `public/pwa-512x512.png` as the store icon).
3. Copy-paste the listing details below:

- **Title:** `Auction Masters – The Cricket Boss`
- **Category:** `Games → Sports`
- **Age Rating:** `Everyone (PEGI 3+)`
- **Short Description:**
  > Build your dream T20 franchise with 10 real teams, 225 players in 33 auction sets, offline mode, live friend rooms, Hindi banter, and 1-minute 3D stadium matches.
- **Full Description:**
  > Step into a 3D cricket auction hall and run your own franchise from retention to the league table. Choose from 9 playable managers (4 female, 5 male), pick any of the 10 real IPL teams with a ₹120 Cr purse, and retain up to 4 star players before bidding begins.
  >
  > Features:
  > - 225 real cricketers across 33 sets (Batsmen, Bowlers, Wicket Keepers, All-Rounders)
  > - Realistic live Hindi auction hosting and fun rival table sledging
  > - 10 team management tables with a walking tea & food server
  > - Play Offline solo against AI or Play with Friends in real-time private rooms
  > - 14-match, 20-over league season (18 points to qualify)
  > - Fast 1-minute 3D night-stadium matches with cheering crowds reacting to fours, sixes, and wickets
4. Add 4–6 screenshots (Mode Select, Character Select, Team Retention, 3D Auction Hall, League Table, 3D Stadium Match) and submit for review.

## Optional: Remove Browser Address Bar on Android (Digital Asset Links)
If using Bubblewrap/PWABuilder TWA, place the generated `assetlinks.json` (with your keystore SHA-256 fingerprint) at `public/.well-known/assetlinks.json` and redeploy your web app.
