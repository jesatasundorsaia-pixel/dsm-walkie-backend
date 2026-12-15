
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(express.json({ limit: "20kb" }));

// CORS
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

const PORT = process.env.PORT || 3000;

const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY;

let supabase = null;

if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
  supabase = createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      }
    }
  );
}

// Home
app.get("/", (req, res) => {
  res.json({
    app: "DSM Walkie Talkie",
    status: "Backend Online",
    security: "Supabase Auth Enabled"
  });
});

// Health
app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Authentication and approval check
async function verifyMember(req, res, next) {
  try {
    if (!supabase) {
      return res.status(500).json({
        error: "Supabase configuration missing"
      });
    }

    const authHeader = req.headers.authorization || "";
    const accessToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!accessToken) {
      return res.status(401).json({
        error: "Please login first"
      });
    }

    // Verify token with Supabase Auth
    const { data: authData, error: authError } =
      await supabase.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return res.status(401).json({
        error: "Invalid or expired login session"
      });
    }

    const user = authData.user;

    // Read the authenticated user's profile
    const userClient = createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        },
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false
        }
      }
    );

    const { data: profile, error: profileError } =
      await userClient
        .from("profiles")
        .select("id, display_name, role, status")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError || !profile) {
      return res.status(403).json({
        error: "Member profile not found"
      });
    }

    if (profile.status !== "approved") {
      return res.status(403).json({
        error:
          profile.status === "blocked"
            ? "Your account is blocked"
            : "Your account is waiting for admin approval"
      });
    }

    if (!["owner", "admin", "member"].includes(profile.role)) {
      return res.status(403).json({
        error: "Invalid account role"
      });
    }

    req.dsmUser = {
      id: user.id,
      role: profile.role,
      name: profile.display_name
    };

    next();

  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(500).json({
      error: "Authentication failed"
    });
  }
}

// Secure LiveKit Token
app.post("/token", verifyMember, async (req, res) => {
  try {
    const room = req.body.room;

    if (room !== "dsm-main") {
      return res.status(403).json({
        error: "Invalid room"
      });
    }

    if (!LIVEKIT_URL ||
        !LIVEKIT_API_KEY ||
        !LIVEKIT_API_SECRET) {
      return res.status(500).json({
        error: "LiveKit configuration missing"
      });
    }

    const token = new AccessToken(
      LIVEKIT_API_KEY,
      LIVEKIT_API_SECRET,
      {
        identity: req.dsmUser.id,
        name: req.dsmUser.name || req.dsmUser.role,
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

    return res.json({
      token: jwt,
      serverUrl: LIVEKIT_URL,
      member: {
        name: req.dsmUser.name,
        role: req.dsmUser.role
      }
    });

  } catch (error) {
    console.error("LiveKit Token Error:", error);

    return res.status(500).json({
      error: "Token generation failed"
    });
  }
});

app.listen(PORT, () => {
  console.log(
    "DSM Secure Walkie Talkie running on port " + PORT
  );
});
