# DCL Gacha

**Ducty Challenge List Gacha** – an unofficial fan-made card collecting game where each card is a challenge list level.

## Features
- Free packs: 1 pack every 10 minutes, hold up to 10, open one or all at once
- Rarities set automatically by list position: #1 Apex, #2-5 Mythic, #6-25 Legendary, #26-35 Epic, #36-50 Rare, #51+ Common
- Live sync: the site re-checks the challenge list every minute (set the data URL in `config.js`)
- Inventory (with search + rarity filter) and a full Collection view
- Admin panel (unlocked with the admin code):
  - Show / hide / copy the admin code
  - Give or remove cards from your inventory
  - Add and delete level cards, with thumbnails (image link, YouTube link, or upload from your device)
  - Export `data.js` so new cards appear for everyone

## Host it on GitHub Pages
1. Create a new GitHub repository (e.g. `dcl-gacha`).
2. Upload all files in this folder (`index.html`, `style.css`, `app.js`, `data.js`, `README.md`).
3. Go to **Settings → Pages**, set **Source** to `Deploy from a branch`, pick `main` and `/ (root)`, then save.
4. Your site will be live at `https://<your-username>.github.io/dcl-gacha/`.

## Adding level cards for everyone
Cards you add in the Admin panel are saved in *your* browser only. To publish them:
1. Admin panel → **Export data.js**
2. Replace `data.js` in your repo with the downloaded file and commit.

## Admin code note
The repo only contains a SHA-256 **hash** of the admin code, not the code itself.
Because this is a static site with no server, the admin check runs in the browser, so it keeps casual
visitors out but is not real security. Player progress is stored in each player's own browser, so
nothing an admin does affects other players' inventories.

## Disclaimer
Unofficial fan project. Not affiliated with Geometry Dash, RobTop Games or any challenge list.
