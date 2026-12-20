// Creates or updates the single administrator account from environment variables.
// Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in the deployment environment
// before running: npm run create-admin
require("dotenv").config();

const bcrypt = require("bcryptjs");
const { prisma } = require("./config/db");

async function main() {
  const name = (process.env.ADMIN_NAME || "Administrator").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set ADMIN_EMAIL to a valid email address.");
  }
  if (password.length < 12 || password.length > 72) {
    throw new Error("Set ADMIN_PASSWORD to a strong password between 12 and 72 characters.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing && existing.role !== "ADMIN") {
    throw new Error("That email already belongs to a non-admin account. Choose a separate admin email.");
  }

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { name, passwordHash, role: "ADMIN", isActive: true, emailVerified: true }
    });
    console.log(`Administrator ${email} updated successfully.`);
  } else {
    await prisma.user.create({
      data: {
        name, email, role: "ADMIN", passwordHash,
        emailVerified: true, isActive: true
      }
    });
    console.log(`Administrator ${email} created successfully.`);
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
