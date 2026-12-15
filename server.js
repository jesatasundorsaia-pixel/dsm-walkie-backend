
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");
const crypto = require("crypto");

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const PORT = process.env.PORT || 3000;
const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

app.get("/", (req, res) => {
  res.json({ app: "DSM Walkie Talkie", status: "Backend Online" });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

app.post("/token", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const room = req.body.room;

    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
      return res.status(400).json({
        error: "Username must be 3-20 letters or numbers"
      });
    }

    if (room !== "dsm-main") {
      return res.status(403).json({ error: "Invalid room" });
    }

    if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return res.status(500).json({
        error: "LiveKit configuration missing"
      });
    }

    // Unique identity permits multiple users with the same display name.
    const identity = username + "-" + crypto.randomUUID();

    const token = new AccessToken(
      LIVEKIT_API_KEY,
      LIVEKIT_API_SECRET,
      {
        identity,
        name: username,
        ttl: "1h"
      }
    );

    token.addGrant({
      roomJoin: true,
      room: "dsm-main",
      canPublish: true,
      canSubscribe: true
    });

    res.json({
      token: await token.toJwt(),
      serverUrl: LIVEKIT_URL
    });

  } catch (error) {
    console.error("Token Error:", error);
    res.status(500).json({ error: "Token generation failed" });
  }
});

app.listen(PORT, () => {
  console.log("DSM Walkie Talkie running on port " + PORT);
});
