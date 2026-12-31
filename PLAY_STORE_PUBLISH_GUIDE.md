# Publishing to Google Play Store

**Auction Masters – The Cricket Boss** is already configured as a production-ready Progressive Web App (PWA) with icons, offline caching, and `/.well-known` Digital Asset Links support.

Because Google Play requires uploading a signed Android App Bundle (`.aab`) directly through your Google Play Developer Console account, follow these steps to publish it.

## 1. Publish Your Live Web App First
Click **Publish** in AI Studio to get your permanent public HTTPS URL (for example, your deployed app URL).

Make sure these URLs return `200 OK` on your live domain:
- `/` (game home)
- `/manifest.webmanifest`
- `/sw.js`
- `/pwa-192x192.png`
- `/pwa-512x512.png`
- `/pwa-maskable-512x512.png`

## 2. Package the PWA into a Play Store `.aab` (Trusted Web Activity)
Use **PWABuilder** (easiest, no Android Studio required):
1. Go to [pwabuilder.com](https://www.pwabuilder.com/) and enter your live HTTPS URL.
2. Confirm the **Manifest** and **Service Worker** scores pass.
3. Click **Package for stores** → **Android** → **Generate Package**.
4. Set:
   - **Package ID**: e.g. `com.cricketboss.auctionmasters`
   - **App name**: `Auction Masters`
   - **Signing key**: Create a new signing key (save the `.keystore` file and passwords safely!).
5. Download the ZIP containing your signed **`.aab`** file (and signing key details / SHA-256 fingerprint).

*(Alternative CLI option: `npx @bubblewrap/cli init --manifest https://YOUR-DOMAIN/manifest.webmanifest` then `npx @bubblewrap/cli build`.)*

## 3. Add Digital Asset Links (Removes the Browser Address Bar)
After uploading your `.aab` to Google Play Console, copy the **SHA-256 certificate fingerprint** from **Setup → App integrity → App signing key certificate**.

Create `public/.well-known/assetlinks.json` with:
```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.cricketboss.auctionmasters",
      "sha256_cert_fingerprints": [
        "YOUR_SHA256_FINGERPRINT_HERE"
      ]
    }
  }
]
```
Rebuild and republish your web app. The server is already configured to serve `/.well-known/*` publicly.

## 4. Upload to Google Play Console
1. Sign up at [play.google.com/console](https://play.google.com/console) ($25 one-time fee).
2. Click **Create app** → choose **Game**, **Free**.
3. Upload your **`.aab`** under **Testing → Closed testing** (new personal accounts must run a 14-day closed test with at least 12 testers before applying for Production access) or **Production**.
4. Complete the required store listing fields:
   - **App Icon (512×512 PNG)**: Use `public/pwa-512x512.png`.
   - **Feature Graphic (1024×500 PNG/JPG)**: Upload a wide promotional banner of the auction hall/stadium.
   - **Phone & Tablet Screenshots**: 2–8 screenshots of mode select, retention, 3D auction hall, and 3D night stadium match.
   - **Privacy Policy URL**: Link to a simple public privacy policy page (state whether multiplayer names/scores and voice TTS requests are processed).
   - **Content Rating (IARC)** & **Data Safety** form.
5. Submit for Google Play review.
