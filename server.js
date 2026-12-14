
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");

const app = express();
app.use(express.json());

// CORS configuration
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

const PORT = process.env.PORT || 3000;

const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

// Home route
app.get("/", (req, res) => {
  res.json({
    app: "DSM Walkie Talkie",
    status: "Backend Online"
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Generate LiveKit token
app.post("/token", async (req, res) => {
  try {
    const { memberId, room } = req.body;

    if (!memberId || !/^[a-zA-Z0-9_-]{3,30}$/.test(memberId)) {
      return res.status(400).json({
        error: "Invalid Member ID"
      });
    }

    if (room !== "dsm-main") {
      return res.status(403).json({
        error: "Invalid room"
      });
    }

    if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return res.status(500).json({
        error: "LiveKit configuration missing"
      });
    }

    const token = new AccessToken(
      LIVEKIT_API_KEY,
      LIVEKIT_API_SECRET,
      {
        identity: memberId,
        ttl: "1h"
      }
    );

    token.addGrant({
      roomJoin: true,
      room: "dsm-main",
      canPublish: true,
      canSubscribe: true
    });

    const jwt = await token.toJwt();

    res.json({
      token: jwt,
      serverUrl: LIVEKIT_URL
    });

  } catch (error) {
    console.error("Token Error:", error);

    res.status(500).json({
      error: "Token generation failed"
    });
  }
});

app.listen(PORT, () => {
  console.log("DSM Walkie Talkie Backend running on port " + PORT);
});
