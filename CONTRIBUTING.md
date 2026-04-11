# Contributing to StellarVote

Thanks for your interest in contributing. Here's everything you need to get started.

## Quick start

```bash
./setup.sh
docker compose up -d
cd backend && npm install && npm run start:dev
```

Full setup instructions are in the [README](./README.md).

## Finding something to work on

Browse the [open issues](../../issues). Issues labeled `good first issue` are a great starting point. Each issue includes a suggested branch name, execution steps, and a commit message format.

## Workflow

1. Fork the repo
2. Create a branch from `main` using the name suggested in the issue:
   ```bash
   git checkout -b feat/your-feature
   ```
3. Make your changes
4. Run tests before pushing:

   ```bash
   # Backend
   cd backend && npm test -- --runInBand

   # Contract
   cd contract && cargo test
   ```

5. Commit using [Conventional Commits](https://www.conventionalcommits.org):
   ```
   feat(voting): implement GET /voting/elections
   fix(auth): handle expired JWT correctly
   test(contract): add proptest for tally increments
   ```
6. Push and open a pull request against `main`

## Pull request checklist

- [ ] Tests pass locally
- [ ] New code has tests
- [ ] No secrets or `.env` files committed
- [ ] PR description references the issue it closes (`Closes #123`)

## Project structure

```
stellar-vote/
├── backend/        # NestJS API
├── contract/       # Soroban smart contract (Rust)
├── specs/          # Project requirements and design docs
└── .github/        # CI workflows and templates
```

## Questions

Open a [discussion](../../discussions) or comment on the relevant issue.
