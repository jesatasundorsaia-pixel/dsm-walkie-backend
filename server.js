
const express = require("express");
const { AccessToken } = require("livekit-server-sdk");

const app = express();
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

    if (!memberId || !room) {
      return res.status(400).json({
        error: "Member ID and room required"
      });
    }

    if (!API_KEY || !API_SECRET) {
      return res.status(500).json({
        error: "Server credentials missing"
      });
    }

    if (room !== "dsm-main") {
      return res.status(403).json({
        error: "Invalid room"
      });
    }

    const token = new AccessToken(
      API_KEY,
      API_SECRET,
      {
        identity: String(memberId),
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
      serverUrl: "wss://project-ekn1j8en.livekit.cloud"
    });

  } catch (error) {
    res.status(500).json({
      error: "Token generation failed"
    });
  }
});

app.listen(PORT, () => {
  console.log("DSM Backend running on " + PORT);
});
