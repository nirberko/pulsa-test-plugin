const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── CORS — allow all origins so pulsa-client and the TV app can reach it ───
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json());

// ─── Manifest ────────────────────────────────────────────────────────────────
const MANIFEST = {
  id: "com.pulsa.test-sports",
  version: "1.0.0",
  name: "Test Sports Plugin",
  description: "Always-on dummy sports data for testing the Pulsa plugin system.",
  sdk_version: 1,
  author: "Pulsa Dev",
  types: ["player_enrichment"],
  categories: [],           // universal — fires for every channel
  refresh_interval_sec: 30,
};

app.get("/manifest.json", (req, res) => {
  res.json(MANIFEST);
});

// ─── Player Enrichment ───────────────────────────────────────────────────────
//
// Returns a live-feeling scoreboard + match events.
// The minute counts up in real time (cycles through 0–89 then resets) so the
// display changes every time the TV re-fetches, proving refresh works.
//

const EVENTS = [
  { minute:  8, icon: "goal",        text: "Saka (Arsenal)" },
  { minute: 23, icon: "yellow_card", text: "Palmer (Chelsea)" },
  { minute: 34, icon: "goal",        text: "Havertz (Arsenal)" },
  { minute: 44, icon: "substitution",text: "Mudryk → Sterling (Chelsea)" },
  { minute: 56, icon: "yellow_card", text: "Partey (Arsenal)" },
  { minute: 67, icon: "goal",        text: "Martinelli (Arsenal)" },
  { minute: 74, icon: "own_goal",    text: "Disasi (Chelsea, OG)" },
  { minute: 81, icon: "red_card",    text: "Caicedo (Chelsea)" },
];

function liveMinute() {
  // Cycles through 1–90 based on real wall-clock time — resets every 90 min.
  return (Math.floor(Date.now() / 60_000) % 90) + 1;
}

app.post("/enrich", (req, res) => {
  const minute = liveMinute();

  // Home score increases as goals tick past their minute
  const homeGoals = EVENTS.filter(
    (e) => e.minute <= minute && (e.icon === "goal" || e.icon === "penalty_goal") && e.text.includes("Arsenal") && !e.text.includes("OG"),
  ).length;
  const awayGoals = EVENTS.filter(
    (e) => e.minute <= minute && (e.icon === "goal" || e.icon === "penalty_goal" || e.icon === "own_goal") && e.text.includes("Chelsea") && !e.text.includes("OG"),
  ).length;
  // own goals by Chelsea count for Arsenal
  const ownGoalsForHome = EVENTS.filter(
    (e) => e.minute <= minute && e.icon === "own_goal" && e.text.includes("Chelsea"),
  ).length;

  const homeScore = homeGoals + ownGoalsForHome;
  const awayScore = awayGoals;

  const visibleEvents = EVENTS.filter((e) => e.minute <= minute).slice(-6); // last 6 events

  const status = minute >= 90 ? "finished" : minute === 45 ? "halftime" : "live";

  res.json({
    active: true,
    panels: [
      {
        id: "score",
        type: "scoreboard",
        title: "Live Match",
        data: {
          league: "Premier League",
          round: "Round 30",
          home: {
            name: "Arsenal",
            logo: "https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg",
            score: homeScore,
          },
          away: {
            name: "Chelsea",
            logo: "https://upload.wikimedia.org/wikipedia/en/c/cc/Chelsea_FC.svg",
            score: awayScore,
          },
          minute: minute < 90 ? minute : null,
          status,
        },
      },
      {
        id: "events",
        type: "list",
        title: "Match Events",
        items: visibleEvents.length > 0 ? visibleEvents : [
          { icon: "•", text: "Kick-off" },
        ],
      },
    ],
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({ plugin: MANIFEST.id, status: "ok" });
});

app.listen(PORT, () => {
  console.log(`pulsa-test-plugin listening on port ${PORT}`);
});
