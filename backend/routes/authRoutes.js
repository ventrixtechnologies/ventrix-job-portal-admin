const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { prisma } = require("../config/db");
const {
  signAdminToken,
  authenticateAdminToken
} = require("../middleware/adminAuth");

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again in 15 minutes." }
});
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again in 15 minutes." }
});
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase().slice(0, 191) : "";
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const wrap = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

router.post("/login", loginLimiter, wrap(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;

  if (!email || typeof password !== "string" || !password || password.length > 200) {
    return res.status(400).json({ success: false, message: "Email and password are required." });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const isAdmin = user && user.role === "ADMIN" && user.isActive && user.emailVerified;
  const passwordOk = await bcrypt.compare(password, isAdmin ? user.passwordHash : DUMMY_HASH);

  if (!isAdmin || !passwordOk) {
    return res.status(401).json({ success: false, message: "Invalid email or password." });
  }

  return res.json({
    success: true,
    token: signAdminToken(user.id),
    user: publicUser(user)
  });
}));

router.get("/me", authenticateAdminToken, wrap(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
  if (!user || user.role !== "ADMIN" || !user.isActive) {
    return res.status(401).json({ success: false, message: "Session is no longer valid." });
  }
  return res.json({ success: true, user: publicUser(user) });
}));

router.put("/change-password", authenticateAdminToken, passwordLimiter, wrap(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (
    typeof currentPassword !== "string" || typeof newPassword !== "string" ||
    !currentPassword || !newPassword
  ) {
    return res.status(400).json({ success: false, message: "Current password and new password are required." });
  }
  if (newPassword.length < 8 || newPassword.length > 72) {
    return res.status(400).json({ success: false, message: "The new password must be 8 to 72 characters." });
  }

  const user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
  if (!user || user.role !== "ADMIN" || !user.isActive) {
    return res.status(401).json({ success: false, message: "Session is no longer valid." });
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return res.status(400).json({ success: false, message: "The current password is incorrect." });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12) }
  });
  return res.json({ success: true });
}));

module.exports = router;
