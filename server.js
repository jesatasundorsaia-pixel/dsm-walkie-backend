
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");
const crypto = require("crypto");

const app = express();
app.use(express.json({ limit: "10kb" }));

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const PORT = process.env.PORT || 3000;
const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

let sharedPassword = process.env.DSM_SHARED_PASSWORD;
app.get("/config-check", (req, res) => {
  res.json({
    passwordConfigured: Boolean(sharedPassword),
    backend: "DSM Walkie Talkie"
  });
});
const ownerSecret = process.env.DSM_OWNER_SECRET;

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function validUsername(name) {
  return typeof name === "string" &&
    /^[a-zA-Z0-9_-]{3,20}$/.test(name);
}

app.get("/", (req, res) => {
  res.json({ app: "DSM Walkie Talkie", status: "Backend Online" });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Join room: shared password must be correct
app.post("/token", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!validUsername(username)) {
      return res.status(400).json({ error: "Invalid username" });
    }

    if (!sharedPassword || !safeEqual(password, sharedPassword)) {
      return res.status(401).json({ error: "Incorrect room password" });
    }

    if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return res.status(500).json({ error: "LiveKit configuration missing" });
    }

    const identity = crypto.randomUUID();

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

    return res.json({
      token: await token.toJwt(),
      serverUrl: LIVEKIT_URL
    });

  } catch (error) {
    console.error("Token error:", error);
    res.status(500).json({ error: "Token generation failed" });
  }
});

// Only owner can change the shared password
app.post("/owner/change-password", (req, res) => {
  const { ownerSecret: suppliedSecret, newPassword } = req.body;

  if (!ownerSecret || !safeEqual(suppliedSecret, ownerSecret)) {
    return res.status(403).json({ error: "Owner authentication failed" });
  }

  if (typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128) {
    return res.status(400).json({
      error: "Password must be 8-128 characters"
    });
  }

  sharedPassword = newPassword;

  res.json({
    success: true,
    message: "Room password changed successfully"
  });
});

app.listen(PORT, () => {
  console.log("DSM Walkie Talkie running on port " + PORT);
});
