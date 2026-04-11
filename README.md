# StellarVote

> Decentralized, transparent voting on the [Stellar](https://stellar.org) blockchain.

[![Backend CI](https://github.com/cybermax4200/stellar-vote/actions/workflows/backend.yml/badge.svg)](https://github.com/cybermax4200/stellar-vote/actions/workflows/backend.yml)
[![Contract CI](https://github.com/cybermax4200/stellar-vote/actions/workflows/contract.yml/badge.svg)](https://github.com/cybermax4200/stellar-vote/actions/workflows/contract.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

StellarVote lets anyone create and participate in elections where every vote is recorded on the Stellar blockchain — publicly verifiable, tamper-proof, and auditable by anyone with a transaction hash.

---

## How it works

1. A user registers and gets a Stellar keypair generated and encrypted server-side
2. An election creator deploys an election to the Soroban smart contract
3. Voters cast votes on-chain via the NestJS API
4. Anyone can verify any vote independently using the transaction hash on [stellar.expert](https://stellar.expert)

```
User → NestJS API → Soroban Contract (Stellar Testnet)
              ↓
         PostgreSQL (user accounts, vote history)
```

---

## Project structure

```
stellar-vote/
├── backend/        # NestJS REST API (auth, voting, Stellar relay)
├── contract/       # Soroban smart contract (Rust)
├── specs/          # Requirements, design, and task docs
└── .github/        # CI workflows, issue and PR templates
```

---

## Quick start

### Prerequisites

- [Node.js](https://nodejs.org) v20+
- [Docker](https://docs.docker.com/get-docker/)
- [Rust](https://rustup.rs) + `wasm32-unknown-unknown` target _(contract only)_
- [Stellar CLI](https://developers.stellar.org/docs/tools/developer-tools/cli/install-cli) _(contract deployment only)_

### Run locally

```bash
# 1. Clone
git clone https://github.com/cybermax4200/stellar-vote.git
cd stellar-vote

# 2. Generate secrets and set up .env
./setup.sh

# 3. Start Postgres
docker compose up -d

# 4. Install and start the backend
cd backend && npm install && npm run start:dev
```

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

---

## API overview

| Method | Endpoint                         | Auth | Description                        |
| ------ | -------------------------------- | ---- | ---------------------------------- |
| POST   | `/api/v1/auth/register`          | —    | Register and get a Stellar keypair |
| POST   | `/api/v1/auth/login`             | —    | Login and get JWT                  |
| GET    | `/api/v1/auth/me`                | JWT  | Get your profile                   |
| POST   | `/api/v1/voting/elections`       | JWT  | Create an election                 |
| POST   | `/api/v1/voting/cast`            | JWT  | Cast a vote                        |
| GET    | `/api/v1/stellar/network-status` | —    | Check Stellar network              |
| GET    | `/api/v1/health`                 | —    | Health check                       |

Full interactive docs at `http://localhost:3000/api/docs` (Swagger UI).

---

## Environment variables

`setup.sh` auto-generates secrets. You only need to fill in your Stellar keys.

| Variable                    | Auto-generated | Description                                 |
| --------------------------- | -------------- | ------------------------------------------- |
| `ENCRYPTION_KEY`            | ✅             | AES-256-GCM key for encrypting private keys |
| `JWT_SECRET`                | ✅             | JWT signing secret                          |
| `DATABASE_URL`              | ✅             | Postgres connection string                  |
| `STELLAR_MASTER_SECRET_KEY` | ❌             | Your Stellar account secret key (`S...`)    |
| `STELLAR_MASTER_PUBLIC_KEY` | ❌             | Your Stellar account public key (`G...`)    |
| `SOROBAN_CONTRACT_ID`       | ❌             | Deployed contract ID (`C...`)               |

### Get a free testnet keypair

1. Go to [Stellar Laboratory](https://laboratory.stellar.org/#account-creator?network=test)
2. Generate a keypair and fund it with test XLM
3. Paste the keys into `backend/.env`

---

## Smart contract

The Soroban contract in `contract/` handles all on-chain logic: election creation, state transitions, vote casting, and tally tracking.

```bash
# Build
cd contract && cargo build

# Test
cargo test

# Deploy to testnet (requires Stellar CLI)
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/stellar_vote.wasm \
  --source <your-secret-key> \
  --network testnet
```

Paste the output contract ID into `SOROBAN_CONTRACT_ID` in `backend/.env`.

---

## Contributing

StellarVote is actively looking for contributors. There are **180 open issues** across all skill levels — backend, smart contract, testing, DevOps, and frontend.

Browse issues labeled [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) to get started.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow.

---

## Security

Found a vulnerability? Please report it privately — see [SECURITY.md](./SECURITY.md).

---

## License

MIT — see [LICENSE](./LICENSE).
