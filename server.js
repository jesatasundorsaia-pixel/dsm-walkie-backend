
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");
const crypto = require("crypto");

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(express.static("public"));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const PORT = process.env.PORT || 3000;
const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

const ROOM = "dsm-main";
const online = new Map();
const offline = [];
const MAX_OFFLINE = 30;

function cleanOld() {
  const now = Date.now();
  for (const [id, member] of online) {
    if (now - member.lastSeen > 65000) {
      markOffline(id);
    }
  }
}

function markOffline(id) {
  const member = online.get(id);
  if (!member) return;

  online.delete(id);
  offline.unshift({
    username: member.username,
    leftAt: Date.now()
  });

  offline.splice(MAX_OFFLINE);
}

app.get("/", (req, res) => {
  res.json({ app: "DSM Walkie Talkie", status: "Backend Online" });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Generate token using username only
app.post("/token", async (req, res) => {
  try {
    const { username, room } = req.body;

    if (
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_-]{3,20}$/.test(username)
    ) {
      return res.status(400).json({ error: "Invalid username" });
    }

    if (room !== ROOM) {
      return res.status(403).json({ error: "Invalid room" });
    }

    if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return res.status(500).json({
        error: "LiveKit configuration missing"
      });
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
      room: ROOM,
      canPublish: true,
      canSubscribe: true
    });

    res.json({
      token: await token.toJwt(),
      serverUrl: LIVEKIT_URL,
      identity
    });
  } catch (error) {
    console.error("Token error:", error.message);
    res.status(500).json({ error: "Token generation failed" });
  }
});

// Join presence
app.post("/presence/join", (req, res) => {
  const { id, username } = req.body;

  if (
    typeof id !== "string" ||
    typeof username !== "string" ||
    !/^[a-zA-Z0-9_-]{3,20}$/.test(username)
  ) {
    return res.status(400).json({ error: "Invalid presence data" });
  }

  const existing = online.get(id);

  if (!existing) {
    offline.splice(
      offline.findIndex(m => m.username === username),
      1
    );

    online.set(id, {
      username,
      joinedAt: Date.now(),
      lastSeen: Date.now()
    });
  } else {
    existing.lastSeen = Date.now();
  }

  res.json({ success: true });
});

// Heartbeat and presence list
app.get("/presence", (req, res) => {
  cleanOld();

  res.json({
    online: Array.from(online.entries()).map(([id, m]) => ({
      id,
      username: m.username,
      joinedAt: m.joinedAt
    })),
    offline: offline.map(m => ({
      username: m.username,
      leftAt: m.leftAt
    }))
  });
});

// Leave room
app.post("/presence/leave", (req, res) => {
  const { id } = req.body;

  if (typeof id === "string") {
    markOffline(id);
  }

  res.json({ success: true });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("DSM Backend running on port " + PORT);
});
