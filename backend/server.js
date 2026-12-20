require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { prisma } = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");

const secret = process.env.ADMIN_JWT_SECRET;
if (!secret || secret.length < 32) {
  console.error(
    "ADMIN_JWT_SECRET is missing or too short (use at least 32 characters). See .env.example."
  );
  process.exit(1);
}

const app = express();
const PORT = Number(process.env.PORT) || 5001;

const allowedOrigins = (
  process.env.ADMIN_ORIGINS || "http://localhost:3001,http://127.0.0.1:3001"
)
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.set("trust proxy", 1); // behind Render's proxy: needed for per-IP rate limits
app.disable("x-powered-by");

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204
  })
);
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store"
  });
  next();
});
app.use(express.json({ limit: "100kb" }));

app.get("/health", (req, res) => res.json({ ok: true, service: "ventrix-admin-api" }));

// Auth routes first: the admin routes below require a login for everything.
app.use("/api/v1/admin/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);

app.use((req, res) =>
  res.status(404).json({ success: false, message: "Route not found." })
);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid request body." });
  }
  console.error("Unhandled error:", error);
  return res.status(500).json({ success: false, message: "Something went wrong." });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`VentrixCarros Admin API running on port ${PORT}`);
  console.log(`Allowed origins: ${allowedOrigins.join(", ")}`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
