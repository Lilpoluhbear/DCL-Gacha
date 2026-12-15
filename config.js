// Live sync settings for DCL Gacha.
//
// url: a link that returns the challenge list as JSON (an array of levels, or an object
//      with a "levels" / "list" / "data" array). Each level should have a name and ideally a
//      rank/position, creator/publisher, level id and thumbnail or video link.
//      Leave it empty to use the built-in list in data.js.
//      The list's server must allow other sites to read it (CORS: Access-Control-Allow-Origin: *).
// refreshSeconds: how often the site re-checks the list (minimum 15).
// skipLegacy: ignore levels marked as legacy.
//
// Rarity is always set automatically from the list position:
//   #1 Apex, #2-5 Mythic, #6-25 Legendary, #26-35 Epic, #36-50 Rare, #51+ Common.
window.LIST_CONFIG = {
  url: "",
  refreshSeconds: 60,
  skipLegacy: true
};
