// Creates the one table this project adds to the shared database: Interview.
// Safe to run more than once (it does nothing if the table already exists)
// and it never changes or deletes any existing table.
require("dotenv").config();
const { prisma } = require("../config/db");

const CREATE_INTERVIEW = `
CREATE TABLE IF NOT EXISTS \`Interview\` (
  \`id\` VARCHAR(191) NOT NULL,
  \`applicationId\` VARCHAR(191) NOT NULL,
  \`scheduledAt\` DATETIME(3) NOT NULL,
  \`mode\` ENUM('VIDEO', 'PHONE', 'ONSITE') NOT NULL DEFAULT 'VIDEO',
  \`status\` ENUM('SCHEDULED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL,
  INDEX \`Interview_applicationId_idx\`(\`applicationId\`),
  INDEX \`Interview_status_scheduledAt_idx\`(\`status\`, \`scheduledAt\`),
  INDEX \`Interview_createdAt_idx\`(\`createdAt\`),
  PRIMARY KEY (\`id\`),
  CONSTRAINT \`Interview_applicationId_fkey\` FOREIGN KEY (\`applicationId\`)
    REFERENCES \`Application\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
`;

async function main() {
  // The main project's tables must already exist.
  await prisma.$queryRaw`SELECT 1 FROM \`Application\` LIMIT 1`;
  await prisma.$executeRawUnsafe(CREATE_INTERVIEW);
  await prisma.$queryRaw`SELECT 1 FROM \`Interview\` LIMIT 1`;
  console.log("Database is ready: the Interview table exists.");
}

main()
  .catch((error) => {
    console.error("Database setup failed:", error.message);
    console.error(
      "Check DATABASE_URL, and that the main VentrixCarros database is the one it points to."
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
