#!/usr/bin/env bash
set -e

ENV_FILE="backend/.env"

echo "==> Setting up StellarVote backend..."

# Copy .env if it doesn't exist
if [ ! -f "$ENV_FILE" ]; then
  cp backend/.env.example "$ENV_FILE"
  echo "==> Created $ENV_FILE from .env.example"
else
  echo "==> $ENV_FILE already exists, skipping copy"
fi

# Generate ENCRYPTION_KEY if placeholder
if grep -q "^ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000" "$ENV_FILE"; then
  KEY=$(openssl rand -hex 32)
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$KEY/" "$ENV_FILE"
  echo "==> Generated ENCRYPTION_KEY"
fi

# Generate JWT_SECRET if placeholder
if grep -q "^JWT_SECRET=change-this-in-production" "$ENV_FILE"; then
  SECRET=$(openssl rand -hex 32)
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$SECRET/" "$ENV_FILE"
  echo "==> Generated JWT_SECRET"
fi

# Set default DATABASE_URL for docker-compose if still placeholder
if grep -q "^DATABASE_URL=postgresql://user:password" "$ENV_FILE"; then
  sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://stellaruser:stellarpass@localhost:5432/stellarvote|" "$ENV_FILE"
  echo "==> Set DATABASE_URL for local Docker Postgres"
fi

echo ""
echo "==> Done. Next steps:"
echo "    1. Start Postgres:  docker compose up -d"
echo "    2. Install deps:    cd backend && npm install"
echo "    3. Start server:    npm run start:dev"
echo ""

# Warn if Stellar keys are still placeholders
MISSING=0
if grep -q "^STELLAR_MASTER_SECRET_KEY=S\.\.\." "$ENV_FILE" || grep -q "^STELLAR_MASTER_SECRET_KEY=$" "$ENV_FILE"; then
  echo "  [!] STELLAR_MASTER_SECRET_KEY is not set"
  MISSING=1
fi
if grep -q "^STELLAR_MASTER_PUBLIC_KEY=G\.\.\." "$ENV_FILE" || grep -q "^STELLAR_MASTER_PUBLIC_KEY=$" "$ENV_FILE"; then
  echo "  [!] STELLAR_MASTER_PUBLIC_KEY is not set"
  MISSING=1
fi
if grep -q "^SOROBAN_CONTRACT_ID=C\.\.\." "$ENV_FILE" || grep -q "^SOROBAN_CONTRACT_ID=$" "$ENV_FILE"; then
  echo "  [!] SOROBAN_CONTRACT_ID is not set"
  MISSING=1
fi

if [ $MISSING -eq 1 ]; then
  echo ""
  echo "  These are only needed if you're working on Stellar/voting features."
  echo "  Get a free testnet keypair at: https://laboratory.stellar.org/#account-creator?network=test"
  echo "  Then fill them in backend/.env"
fi
