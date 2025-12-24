const express = require("express");
const cors = require("cors");

const path = require("path");
const fs = require("fs");
const cookieParser = require("cookie-parser");
const routes = require("./routes/index");

const app = express();
app.set("trust proxy", 1);

// CORS: allow multiple origins (dev + deployed)
const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:3000",
  process.env.FRONTEND_URL_2,
  process.env.FRONTEND_URL_3,
].filter(Boolean);
app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps or curl requests)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Set-Cookie"],
  })
);
app.use(express.json({ limit: "40mb" }));
app.use(express.urlencoded({ limit: "40mb", extended: true }));
app.use(cookieParser());
try {
  const helmet = require("helmet");
  const compression = require("compression");
  app.use(helmet());
  app.use(compression());
} catch (e) {
  console.error(e);
}
// Health check
app.get("/", (req, res) => {
  res.send("API is running");
});

// Mount API routes
app.use("/api", routes);

app.get("/api/ping", (req, res) => {
  res.json({ message: "pong" });
});

// NOTE: Serving uploads statically is risky. Prefer signed/authorized access.
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}


module.exports = app;
