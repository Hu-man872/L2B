#!/bin/bash
set -e

echo "🚀 Starting L2B Operations System..."

# Run Prisma db push to sync schema (idempotent)
echo "📦 Syncing database schema..."
npx prisma db push --skip-generate 2>&1

# Seed the database (only if users table is empty)
echo "🌱 Checking if seed is needed..."
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const count = await p.user.count();
  await p.\$disconnect();
  if (count === 0) {
    console.log('  No users found — running seed...');
    process.exit(0);
  } else {
    console.log('  Database already seeded (' + count + ' users). Skipping.');
    process.exit(1);
  }
})();
" && node prisma/seed.js || true

# Start the Express server
echo "✓ Starting server..."
exec node server/index.js
