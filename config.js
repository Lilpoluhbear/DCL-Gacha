// Live sync settings for DCL Gacha.
//
// url:     where the challenge list data comes from (set to the Ducty list's Supabase table).
// apikey:  the Supabase "anon" public key. Paste it between the quotes below.
//          (Find it in the list site: F12 -> Network -> click the ducty_store request ->
//           Headers -> "apikey". The anon key is meant to be public.)
// refreshSeconds: how often the site re-checks the list (minimum 15).
// skipLegacy: ignore levels marked as legacy.
//
// Rarity is always set automatically from the list position:
//   #1 Apex, #2-5 Mythic, #6-25 Legendary, #26-35 Epic, #36-50 Rare, #51+ Common.
window.LIST_CONFIG = {
  url: "https://vwmjljwldmsrttepiuhq.supabase.co/rest/v1/ducty_store?select=value&key=eq.ducty-challenge-list-v2",
  apikey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3bWpsandsZG1zcnR0ZXBpdWhxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyMzI4MzEsImV4cCI6MjEwMTgwODgzMX0.pUvWS8CuX1Ww9CUkJ4wmlyWCc0iSarwCPW58n2QCmIo",
  refreshSeconds: 60,
  skipLegacy: true
};
