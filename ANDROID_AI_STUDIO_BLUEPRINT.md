# Auction Masters – The Cricket Boss (Copyright-Free Android App Blueprint)

Paste everything in this file into a **new Google AI Studio Build** chat (Android / Kotlin + Jetpack Compose mode, or Web mode if you want the 3D browser edition) to recreate the complete copyright-free game from scratch.

---

## Master Prompt (Paste Into New Google AI Studio Account)

Build **Auction Masters – The Cricket Boss**, a **100% copyright-free** T20 cricket franchise auction, league, and championship game using original fictional teams, original fictional stadiums, original fictional coaches, and 265 original fictional players. Do NOT use any real cricket league names, real franchise names, real stadium names, real coaches, or real cricketer names.

### 1. Studio Intro (Unskippable)
- First screen on launch: dark luxury studio intro card.
- Title: **Prabh Sandhu Creation**
- Credits: **Founder: Prabh Sandhu** · **Co-Founder: Shooter Dhillon**
- Duration: **3.8s hold + 0.45s smooth fade** into Mode Select.
- **NO Skip button** and NO click-to-skip.

### 2. Mode Select, Character & Team Retention
- **Modes**: `Offline Mode` (solo vs 9 AI franchises) and `Multiplayer Room` (room code invite flow, shared auction, real-time bidding, skip excludes ALL real human teams).
- **Playable Owner Characters**: 9 original characters (4 female, 5 male) with distinct suit/hair colors and titles (`Franchise Owner`, `Team Director`, `Strategy Lead`, `Head of Auctions`, `Managing Partner`, `Club Chairman`, `Team Mentor`, `Head Scout`, `Executive Producer`).
- **Retention Phase**: Pick 1 of the 10 original franchises, retain up to **4 star players** from that franchise's 4 retained fictional players (deducted from the **₹120.00 Cr** starting purse), then enter the live Auction Hall.

### 3. Copyright-Free Franchises (10 Original Teams)
| Internal ID | Team Name | Short | City | Stadium | Coach | Motto | Primary | Secondary |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `MI` | Mumbai Mariners | `MM` | Mumbai | Harbour Cricket Arena | Vikram Deshmukh | Sail to Victory | `#004BA0` | `#D1AB3E` |
| `CSK` | Chennai Kingsmen | `CKM` | Chennai | Marina Oval | Karthik Subramanian | Rise With Pride | `#F2C500` | `#0E4C92` |
| `RCB` | Bengaluru Strikers | `BLS` | Bengaluru | Garden City Arena | Rohan Menon | Strike Fearless | `#C8102E` | `#D4AF37` |
| `KKR` | Kolkata Guardians | `KGD` | Kolkata | Riverfront Stadium | Sourav Chatterjee | Guard the Crown | `#5B2C91` | `#E5B84B` |
| `SRH` | Hyderabad Hawks | `HHK` | Hyderabad | Deccan Dome | Nikhil Reddy | Soar Above | `#F26522` | `#1E1E1E` |
| `RR` | Jaipur Tigers | `JPT` | Jaipur | Pink City Stadium | Rajveer Shekhawat | Roar Forever | `#EA1A85` | `#1B3A8A` |
| `PBKS` | Punjab Lions | `PBL` | Mohali | Northland Cricket Arena | Harjinder Sandhu | Play With Heart | `#D71920` | `#C5A253` |
| `DC` | Delhi Falcons | `DLF` | New Delhi | Capital Cricket Park | Siddharth Verma | Fly Higher | `#17479E` | `#D71920` |
| `LSG` | Lucknow Chargers | `LKC` | Lucknow | Gomti Stadium | Aarav Tiwari | Charge Ahead | `#0093C9` | `#F26522` |
| `GT` | Ahmedabad Gladiators | `AMG` | Ahmedabad | Sabarmati Arena | Pranav Patel | Forge Victory | `#1C2E4A` | `#D4AF37` |

- **Purse & Squad Rules**: Starting purse `₹120.00 Cr` (`12000` lakhs), min squad `14`, max squad `22`, max overseas in squad `8`, `1` RTM card.

### 4. Player Pool (265 Unique Fictional Players)
- **40 Retained Stars**: 4 unique fictional players per team (`setNumber = 0`), never duplicated in the auction pool.
- **225 Auction Players across 23 Rotating Sets**:
  - Sets 1–22 contain **10 players each**, Set 23 contains **5 players** (`68` Batters, `75` Bowlers, `34` Wicketkeepers, `48` All-Rounders).
  - Rotating set order: Batters → Bowlers → Wicketkeepers → All-Rounders (no consecutive duplicate categories).
  - Generate **100% fictional, unique names** matching each player's country (`India`, `Australia`, `England`, `South Africa`, `New Zealand`, `West Indies`, `Sri Lanka`, `Afghanistan`, `Bangladesh`, `Ireland`, `Zimbabwe`).
  - Ratings range `74–96`; base prices range `₹30L–₹2.00 Cr`.

### 5. Live Auction Hall & Controls
- **Interactive 3D / Animated Auction Hall**: Center stage auctioneer podium, 10 franchise tables around the room, glowing active-bidder paddle flash, giant LED board with current player/bid/team/timer, confetti burst on SOLD.
- **Top HUD (Row 1)**: Current Set / Lot progress + clickable Players / Purse chip (opens **My Squad** modal).
- **Utility Strip (Row 2)**: **Pinned `Skip` button on the left** (outside horizontal scroll) + swipeable chips for `All Purses`, `Host Voice`, `Mute`, `Lock`, `Graphics Quality`, `League`, `Exit`.
- **Bottom Minimized Bid Pad**: Big **`BID`** button + **`Sledge`** button (triggers playful banter + rival team comeback reply). Do NOT place `Skip` inside the minimized bid pad.
- **Fast Auction Timers**: Lot bidding countdown `3.0s` → Going Once `1.2s` → Going Twice `1.0s` → Sold/Unsold banner `1.2s`.
- **Skip Rule**: In Multiplayer, `Skip` only skips when skipped/no real human team wants to bid; never auto-skip another human player's active team.
- **Local Persistence**: Save auction & league progress locally (`DataStore` / `Room` on Android, `localStorage` on Web).

### 6. Playing XI Builder (Opens After Auction / Entering League)
- **Full-screen workspace** with:
  1. Mode toggle: **`Automatic Best XI`** and **`Manual Build XI`**.
  2. Live stats bar: Selected `X/11`, Overseas `X/4` (max 4 overseas unless squad lacks domestic players), `BAT` avg, `BWL` avg, and role counts (`BAT`, `WK`, `AR`, `BOWL`).
  3. **Single Dedicated Captain & Vice-Captain Selector Bar** right above the board (`Captain (C)` dropdown + `Vice-Captain (VC)` dropdown, enforcing C ≠ VC and auto-defaulting if cleared on Save). **Do NOT put C/VC buttons inside the Playing XI slot cards.**
  4. **Simplified 4-Column Left-to-Right Board**:
     - `Openers` (Slots 1–2)
     - `Middle Order` (Slots 3–5)
     - `Finishers & All-Rounders` (Slots 6–7)
     - `Bowlers & Lower Order` (Slots 8–11)
     - Each filled slot shows batting slot #, player name, OS badge, role badge, rating, and a clean remove `X` button.
  5. **Large Squad Player Pool Below**: Role filter tabs (`All`, `Batters`, `Wicketkeepers`, `All-Rounders`, `Bowlers`), big readable cards showing player name, country, price/retained, rating, role, and read-only `C` / `VC` indicator badges.
  6. Bottom confirm bar: `Keep Current` + `Save & Go to League` (`Auto-Fill & Save` if incomplete).

### 7. Premier T20 League (PTL) & Authentic Page Playoffs
- **10 Teams × 14 Matches Each** (70 total league matches, 20 overs/innings).
- **Points**: Win = `2` pts, Loss = `0` pts, Tie = **Super Over**.
- **Standings Sort**: `Points` → `NRR (3 decimals, all-out counts as 20 overs)` → `Wins`.
- **Top 4 Qualification**: Dashed green cutoff line below `#4`, `Q` badge for Top 4, zone labels `Q1 Spot` (`#1–#2`) and `Elim Spot` (`#3–#4`).
- **Real 4-Team Page Playoff System**:
  1. **Qualifier 1 (Q1)**: `#1 vs #2` — Winner → **PTL Final**, Loser → **Qualifier 2**.
  2. **Eliminator**: `#3 vs #4` — Winner → **Qualifier 2**, Loser → **Eliminated**.
  3. **Qualifier 2 (Q2)**: `Loser Q1 vs Winner Eliminator` — Winner → **PTL Final**, Loser → **Eliminated**.
  4. **PTL Final**: `Winner Q1 vs Winner Q2` — Winner → **PTL Champion** (unlocks Trophy Ceremony).
- **Fair Simulation**: Subtle realistic human edge (`+1.5` bat / `+1.2` bowl) so the player can both win and lose realistically.
- **Live Stage Status Bar**: `League → Q1 & Eliminator → Qualifier 2 → PTL Final → Champion`.
- **Left-to-Right Playoffs Bracket**: Col 1 (`Q1 & Eliminator`), Col 2 (`Qualifier 2`), Col 3 (`PTL Final` + `PTL Champion` banner).
- **Live 1-Minute Match View**: Over-by-over stadium match with runs, wickets, 4s/6s, live target chase, pause/resume, speed/skip, and summary card.

### 8. Championship Trophy Ceremony (Winner Only)
- Unlocked **ONLY** after winning the **PTL Final**.
- Floodlit stadium center stage in the winning team's colors, presenter + **your chosen Captain (`C`)** + 10 teammates, procedural golden championship trophy, confetti, fireworks, sweeping camera, and celebratory fanfare audio.
- **4 Choreographed Phases**:
  1. `1. Walk` — Captain walks up the carpet onto the stage.
  2. `2. Trophy` — Trophy handed to the Captain.
  3. `3. Team` — Teammates sprint onto the stage around the Captain.
  4. `4. Celebrate` — Captain lifts the trophy in the middle of the stadium while the squad jumps and celebrates under fireworks & confetti.
- Collapsible control dock with phase buttons, `Replay`, `Mute`, `League`, and `New Season`.

### 9. Technical & Packaging Notes for Android
- **Target Architecture (Android Native)**: Kotlin, Jetpack Compose, Material 3 (dark luxury `#060b16` / amber `#f59e0b` palette), MVVM + StateFlow, Navigation Compose, DataStore for persistence, and Canvas/SceneView/OpenGL ES or Filament for animated stadium & ceremony scenes.
- **Publishing to APK / Google Play / Uptodown**:
  - Use **Android Studio** to build the signed `.apk` / `.aab` from the generated Kotlin/Compose project.
  - Or wrap the live web app via **Capacitor** or **Bubblewrap (TWA)** using `PLAY_STORE_PUBLISH_GUIDE.md` / `UPTODOWN_PUBLISH_GUIDE.md` in the original project repository.
- **Copyright Notice**: All team names, abbreviations, stadiums, coaches, mottos, league title (`Premier T20 League` / `PTL`), and all 265 player names are completely original and fictional. Studio credits belong to **Prabh Sandhu Creation**.
