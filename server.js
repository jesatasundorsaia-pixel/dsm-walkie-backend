
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");

const app = express();

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.LIVEKIT_API_KEY;
const API_SECRET = process.env.LIVEKIT_API_SECRET;

app.get("/", (req, res) => {
  res.json({
    app: "DSM Walkie Talkie",
    status: "Backend Online"
  });
});

app.post("/token", async (req, res) => {
  try {
    const { memberId, room } = req.body;

    if (!memberId || !/^[a-zA-Z0-9_-]{3,30}$/.test(memberId)) {
      return res.status(400).json({ error: "Invalid Member ID" });
    }

    if (room !== "dsm-main") {
      return res.status(403).json({ error: "Invalid room" });
    }

    if (!API_KEY || !API_SECRET) {
      return res.status(500).json({ error: "Credentials missing" });
    }

    const token = new AccessToken(API_KEY, API_SECRET, {
      identity: memberId,
      ttl: "1h"
    });

    token.addGrant({
      roomJoin: true,
      room: "dsm-main",
      canPublish: true,
      canSubscribe: true
    });

    res.json({
      token: await token.toJwt(),
      serverUrl: process.env.LIVEKIT_URL
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Token generation failed" });
  }
});

app.listen(PORT, () => {
  console.log("DSM Backend running on " + PORT);
});
