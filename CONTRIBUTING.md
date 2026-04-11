# Contributing to StellarVote

First off — thanks for taking the time to contribute. StellarVote is an open source project and every contribution matters, whether it's a bug fix, a new endpoint, a test, or a docs improvement.

## Table of contents

- [Finding something to work on](#finding-something-to-work-on)
- [Local setup](#local-setup)
- [Development workflow](#development-workflow)
- [Commit conventions](#commit-conventions)
- [Pull request guidelines](#pull-request-guidelines)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Questions](#questions)

---

## Finding something to work on

There are **180 open issues** across all skill levels:

| Label                                                               | What it means                                   |
| ------------------------------------------------------------------- | ----------------------------------------------- |
| [`good first issue`](../../issues?q=label%3A%22good+first+issue%22) | Small, well-scoped tasks — great starting point |
| [`help wanted`](../../issues?q=label%3A%22help+wanted%22)           | Medium/high complexity, community help needed   |
| [`backend`](../../issues?q=label%3Abackend)                         | NestJS API work                                 |
| [`contract`](../../issues?q=label%3Acontract)                       | Soroban smart contract (Rust)                   |
| [`testing`](../../issues?q=label%3Atesting)                         | Unit, property-based, and e2e tests             |
| [`frontend`](../../issues?q=label%3Afrontend)                       | Next.js frontend (not yet scaffolded)           |
| [`devops`](../../issues?q=label%3Adevops)                           | CI, Docker, deployment                          |
| [`security`](../../issues?q=label%3Asecurity)                       | Security hardening                              |

Each issue includes a suggested branch name, step-by-step execution guide, and a commit message to use. Just follow the issue.

---

## Local setup

### Prerequisites

- [Node.js](https://nodejs.org) v18+
- [Docker](https://docs.docker.com/get-docker/)
- [Rust](https://rustup.rs) _(contract work only)_

### Steps

```bash
# 1. Fork and clone
git clone https://github.com/YOUR_USERNAME/stellar-vote.git
cd stellar-vote

# 2. Set up environment (auto-generates secrets)
./setup.sh

# 3. Start Postgres
docker compose up -d

# 4. Install and start the backend
cd backend && npm install && npm run start:dev
```

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

> Working on the smart contract? You'll also need a Stellar testnet keypair.
> Get one free at [Stellar Laboratory](https://laboratory.stellar.org/#account-creator?network=test).

---

## Development workflow

```bash
# 1. Create a branch (use the name suggested in the issue)
git checkout -b feat/your-feature

# 2. Make your changes

# 3. Run tests
cd backend && npm test -- --runInBand   # backend
cd contract && cargo test               # contract

# 4. Commit (see conventions below)
git commit -m "feat(voting): implement GET /voting/elections"

# 5. Push and open a PR against main
git push origin feat/your-feature
```

---

## Commit conventions

We use [Conventional Commits](https://www.conventionalcommits.org). Each issue suggests the exact commit message to use.

```
feat(voting): implement GET /voting/elections
fix(auth): handle expired JWT correctly
test(contract): add proptest for tally increments
chore(ci): add dependency vulnerability scan
docs(readme): update quick start instructions
security(auth): add HS256 algorithm validation
```

Format: `type(scope): description`

Common types: `feat`, `fix`, `test`, `chore`, `docs`, `security`, `refactor`

---

## Pull request guidelines

- One PR per issue
- Reference the issue in your PR description: `Closes #123`
- Keep PRs focused — avoid bundling unrelated changes
- All CI checks must pass before review
- New code should have tests (minimum coverage noted in each issue)

### PR checklist

- [ ] Tests pass locally
- [ ] New code is covered by tests
- [ ] No `.env` files or secrets committed
- [ ] PR description includes `Closes #<issue number>`
- [ ] Commit message follows conventional commits format

---

## Project structure

```
stellar-vote/
├── backend/
│   └── src/
│       ├── auth/           # JWT auth, register, login
│       ├── users/          # User entity and service
│       ├── voting/         # Election and vote endpoints
│       ├── stellar/        # Soroban RPC relay, encryption
│       └── common/         # Filters, health check
├── contract/
│   └── src/lib.rs          # Soroban smart contract
├── specs/                  # Requirements, design, tasks
└── .github/                # CI workflows, issue/PR templates
```

---

## Tech stack

| Layer              | Technology                  |
| ------------------ | --------------------------- |
| Smart contract     | Rust, Soroban SDK           |
| Backend            | NestJS, TypeScript, TypeORM |
| Database           | PostgreSQL                  |
| Auth               | JWT (HS256), bcrypt         |
| Encryption         | AES-256-GCM                 |
| Testing (backend)  | Jest, fast-check            |
| Testing (contract) | Rust test, proptest         |
| CI                 | GitHub Actions              |

---

## Questions

- Comment on the relevant issue
- Open a [GitHub Discussion](../../discussions)
- Check the [specs/](./specs/) folder for design context
