# Pixel Arcade

Open the site root to choose a game. Click or tap a card, or select it with the arrow keys and press Enter. **Bloons TD** opens in the same tab. The lobby’s **All games** link returns to the picker. Existing room links with a `?room=CODE` query still open the co-op lobby.

## Adding a game

In `index.html`, use the Bloons card as a template. Set a relative `href` to the new game, replace the cover, title and genre, and keep the Play action. Remove the placeholder’s `aria-disabled`, `role` and `tabindex` attributes. Keep the `selected` class on the first game only. The keyboard controls discover all cards automatically. The cover art uses a 160 × 104 aspect ratio.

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
