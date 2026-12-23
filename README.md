# Pixel Arcade

Open the site root to choose a game. Click or tap a card, or select it with the arrow keys and press Enter. **Bloons TD**, **Angry Birds**, and **Cutting Up** open in the same tab. Each game's **All games** link returns to the picker. Existing room links with a `?room=CODE` query still open the Bloons co-op lobby.

## Adding a game

In `index.html`, use the Bloons card as a template. Set a relative `href` to the new game, replace the cover, title and genre, and keep the Play action. Remove the placeholder’s `aria-disabled`, `role` and `tabindex` attributes. Keep the `selected` class on the first game only. The keyboard controls discover all cards automatically. The cover art uses a 160 × 104 aspect ratio.

## Cutting Up Racing

A zero-build, pure HTML5/ES6/WebGL 3D highway traffic weaving racer in Pixel Arcade (`cutting-up.html`):

- **Custom Zero-Dependency WebGL 3D Engine**: Stylized low-poly 3D rendering across 3 maps (*City Night Highway*, *Red Rock Canyon*, and *Alpine Mountain Pass*), One-Way (3-lane) & Two-Way (4-lane with `2×` oncoming bonus) traffic modes, and Clear Dry / Rain (`1.5×` cash, `86%` wet grip) conditions.
- **13 Unlockable Vehicles & Interactive 3D Garage**: 11 cars (*Hot Hatch* through *Supercar* and score-unlocked *Track RS*) + 2 motorcycles (*Street Bike* & *Superbike*), drag-to-orbit 3D turntable, live engine revving (`Space`), exhausts, Pops & Bangs 3D flames, Stage 2 tunes, rims, wheel styles, camber/stance, aero spoilers, window tints/rider helmets, paints, and neon underglow.
- **3 Camera Views & Street Rivals**: Switch live between *Chase Cam*, *Hood Cam*, and *1st-Person Cockpit/Rider Cam* (with turning steering wheel & functional rear-view mirror), race Solo or join *Street Rivals* packs, and climb the *Weekly Leaderboard*.
- **Full Keyboard, Gamepad & Touch Controls**: `WASD`/Arrows to steer & accelerate, `S`/`Space` to brake, `C` camera, `M` mute, `Esc`/`P` pause, `R` instant retry, plus automatic responsive touch pedals on mobile/tablet screens.

## Angry Birds

A zero-build, pure HTML5/ES6 2D rigid-body physics puzzle game in Pixel Arcade (`angry-birds.html`):

- **True 2D Rigid-Body Impulse Physics**: Oriented box & circle collision detection (SAT + 2-point contact clipping), sequential impulse solver, friction, sleeping bodies, realistic collapsing stacks, rolling boulders, and chain-reacting TNT crates.
- **5 Playable Birds with Mid-Air Powers** (tap or press `Space` mid-air): Red (*Battle Pulse*), Chuck (*Supersonic Dash* vs wood), The Blues (*Triple Split* vs glass), Bomb (*Shockwave Blast* vs stone), and Matilda (*Egg Bomber* + upward boost).
- **12 Handcrafted Levels across 3 Worlds**: *Sunset Mesa*, *Emerald Meadow*, and *Twilight Fortress* culminating in *King Pig's Crown*, with 3-star scoring, unused bird bonuses, and `localStorage` progress persistence.
- **Mouse, Touch & Full Keyboard Controls**: Drag slingshot to aim, drag sky to pan, toggle full-arena overview (`V`), or aim smoothly with `WASD`/Arrows (`Shift` for fine precision), `Space`/`Enter` to fire & trigger abilities, and `R` for instant restart.

## Bloons Web TD

A zero-build, pure HTML5/ES6 browser version of **Bloons Tower Defense** designed to host effortlessly on **GitHub Pages**, scale cleanly across every screen size, play effortlessly on **mobile devices with a hardware keyboard (or touch)**, and support **2–4 player Co-op Multiplayer** with no backend server required.

## Features

- **Classic Bloons TD Gameplay**: 12 bloon tiers (`Red` through `Ceramic` and the `M.O.A.B.` blimp) plus `Camo` and `Regrow` bloons, damage carryover, immunities (Black explosion-proof, White freeze-proof, Lead sharp-proof), and 40 curated waves + endless Freeplay.
- **8 Iconic Towers with Dual 3-Tier Upgrade Paths**: Dart Monkey, Tack Shooter, Sniper Monkey, Bomb Shooter, Ice Monkey, Boomerang Monkey, Super Monkey, and Banana Farm (with classic BTD crosspath rules and targeting modes `First` / `Last` / `Close` / `Strong`).
- **4 Handcrafted Maps**: Monkey Meadow, River Crossing, Twin Trails (dual-path), and Castle Spiral.
- **Mobile + Keyboard First-Class Support**:
  - Smooth 60 FPS virtual map cursor driven by `WASD` or Arrow keys (hold `Shift` for precision movement).
  - Full hotkey gameplay (`1`–`8` pick towers, `Enter` place/select, `Tab`/`[`/`]` cycle placed towers, `Q`/`E` upgrades, `T` target priority, `X` sell, `Space`/`N` next round, `F` speed `1x/2x/3x`, `G` send `$100` to ally, `V` map ping, `C` chat, `?` controls sheet).
  - Never intercepts typing in nickname, room code, or chat inputs; adapts cleanly to mobile soft keyboards and notches (`100dvh`, `env(safe-area-inset-*)`).
  - Ergonomic touch controls with upward placement offset so your finger never hides the tower.
- **Screen-Size Compatible**: Fixed `960 × 600` logical playfield scaled crisply with `devicePixelRatio` so gameplay ranges and multiplayer coordinates match across portrait phones, landscape phones, tablets, Chromebooks, and widescreen desktops.
- **Serverless 2–4 Player Co-op Multiplayer**:
  - **Online Room Code (PeerJS WebRTC)**: 6-character code + one-click shareable invite link (`?room=CODE`).
  - **Direct P2P Code (Serverless WebRTC Offer/Answer)**: Zero external signaling server fallback for strict school/office Wi-Fi networks.
  - **Local Multi-Tab (`BroadcastChannel`)**: Play or test live co-op across two browser tabs with zero network required.
  - Includes **Free-For-All** or **Split Map Zones**, live teammate cursors, `$100` cash gifting, map pings, and co-op chat/emotes.

## Hosting on GitHub Pages

No build step or Node.js server is required:

1. Push this folder to a GitHub repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, either:
   - Select **Deploy from a branch** → `main` / `/ (root)`, **or**
   - Select **GitHub Actions** (uses the included `.github/workflows/pages.yml`).
4. Share your `https://<username>.github.io/<repo>/` URL with friends!

## Running Locally & Tests

```bash
# Run automated simulation unit tests
node --test tests/*.test.mjs

# Serve locally in your browser
python3 -m http.server 8080
# Open http://localhost:8080
```
