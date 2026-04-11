# Implementation Plan: StellarVote

## Overview

Implement the 30% foundation of StellarVote: the full Soroban smart contract in Rust, and the NestJS backend covering AuthModule, UsersModule, StellarModule, VotingModule skeleton, and global infrastructure. Tasks are ordered by dependency — contract first, then backend infrastructure, then feature modules, then wiring.

---

## Tasks

- [x] 1. Scaffold Soroban smart contract crate
  - Create `contract/` directory with `Cargo.toml` declaring `soroban-sdk`, `proptest`, and `proptest-derive` dependencies
  - Create `contract/src/lib.rs` with the `VotingContractTrait` trait, `ContractError` enum (`#[contracterror]`), `ElectionState` enum, `Election` struct, and `DataKey` enum exactly as specified in the design
  - Stub all 8 contract functions returning `Err(ContractError::NotInitialized)` so the crate compiles
  - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.1_

- [ ] 2. Implement `initialize` and contract storage helpers
  - [x] 2.1 Implement `initialize(env, admin)`
    - Read instance storage for `DataKey::Admin`; return `AlreadyInitialized` if present
    - Store admin in instance storage and set `DataKey::ElectionCount` to 0
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [ ]\* 2.2 Write property test for Property 1: Initialize stores admin
    - **Property 1: Initialize stores admin**
    - **Validates: Requirements 1.1, 1.3**
  - [ ]\* 2.3 Write property test for Property 2: Double-initialize is rejected
    - **Property 2: Double-initialize is rejected**
    - **Validates: Requirements 1.2**

- [ ] 3. Implement `create_election`
  - [x] 3.1 Implement `create_election(env, creator, title, candidates)`
    - Validate: empty candidates → `EmptyCandidates`, title > 256 chars → `TitleTooLong`, candidates > 100 → `TooManyCandidates`
    - Call `creator.require_auth()`
    - Read and increment `ElectionCount`; assign new `election_id`
    - Store `Election` struct in persistent storage under `DataKey::Election(id)`
    - Initialize tally map with 0 for each candidate index under `DataKey::Tally(id)`
    - Emit `("election", "created")` event with `(election_id, title)`
    - Return the new `election_id`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [ ]\* 3.2 Write property test for Property 3: Election creation increments counter and emits event
    - **Property 3: Election creation increments counter and emits event**
    - **Validates: Requirements 2.1, 2.6**
  - [ ]\* 3.3 Write property test for Property 4: Created election round-trip
    - **Property 4: Created election round-trip**
    - **Validates: Requirements 2.2, 5.1**
  - [ ]\* 3.4 Write property test for Property 5: Initial tally is all zeros
    - **Property 5: Initial tally is all zeros**
    - **Validates: Requirements 2.7**
  - [ ]\* 3.5 Write property test for Property 6: Input validation rejects invalid elections
    - **Property 6: Input validation rejects invalid elections**
    - **Validates: Requirements 2.3, 2.4, 2.5**

- [ ] 4. Implement `open_election` and `close_election`
  - [x] 4.1 Implement `open_election(env, caller, election_id)`
    - Load election from persistent storage; return `ElectionNotFound` if absent
    - Verify `caller == election.creator`; return `Unauthorized` otherwise
    - Match on `election.state`: `Open` → `AlreadyOpen`, `Closed` → `ElectionClosed`, `Pending` → transition to `Open`
    - Persist updated election; emit `("election", "opened")` event
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 4.2 Implement `close_election(env, caller, election_id)`
    - Load election; verify caller is creator; return `Unauthorized` otherwise
    - Return error if state is not `Open` (maps to `ElectionClosed` per design)
    - Transition state to `Closed`; persist; emit `("election", "closed")` event
    - _Requirements: 3.6, 3.7, 3.8, 3.9_
  - [ ]\* 4.3 Write property test for Property 7: Open election lifecycle
    - **Property 7: Open election lifecycle**
    - **Validates: Requirements 3.1, 3.3, 3.4, 3.5**
  - [ ]\* 4.4 Write property test for Property 8: Close election lifecycle
    - **Property 8: Close election lifecycle**
    - **Validates: Requirements 3.6, 3.8, 3.9**
  - [ ]\* 4.5 Write property test for Property 9: Election authorization
    - **Property 9: Election authorization**
    - **Validates: Requirements 3.2, 3.7**

- [ ] 5. Implement `cast_vote`
  - [x] 5.1 Implement `cast_vote(env, voter, election_id, candidate_index)`
    - Call `voter.require_auth()`
    - Load election; return `ElectionNotFound` if absent
    - Return `ElectionNotOpen` if state is `Pending`, `ElectionClosed` if state is `Closed`
    - Return `CandidateOutOfRange` if `candidate_index >= candidates.len()`
    - Check `DataKey::Vote(election_id, voter.clone())`; return `DuplicateVote` if present
    - Store vote record; increment tally for `candidate_index`; emit `("vote", "voted")` event
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_
  - [ ]\* 5.2 Write property test for Property 10: Voting requires open election
    - **Property 10: Voting requires open election**
    - **Validates: Requirements 4.1, 4.7**
  - [ ]\* 5.3 Write property test for Property 11: Out-of-range candidate is rejected
    - **Property 11: Out-of-range candidate is rejected**
    - **Validates: Requirements 4.2**
  - [ ]\* 5.4 Write property test for Property 12: Vote round-trip and duplicate prevention
    - **Property 12: Vote round-trip and duplicate prevention**
    - **Validates: Requirements 4.3, 4.4, 5.5**
  - [ ]\* 5.5 Write property test for Property 13: Tally increments on valid vote
    - **Property 13: Tally increments on valid vote**
    - **Validates: Requirements 4.5**

- [x] 6. Implement `get_election`, `get_results`, and `has_voted`
  - Implement `get_election(env, election_id)`: load from persistent storage, return `ElectionNotFound` if absent
  - Implement `get_results(env, election_id)`: load tally map, return `ElectionNotFound` if absent
  - Implement `has_voted(env, election_id, voter)`: return `true` if `DataKey::Vote(election_id, voter)` exists, `false` otherwise
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 7. Checkpoint — smart contract
  - Ensure `cargo test` passes for all contract unit and property tests; ask the user if questions arise.

- [x] 8. Scaffold NestJS backend project
  - Initialize `backend/` with `nest new` (or equivalent `package.json`) including dependencies: `@nestjs/common`, `@nestjs/core`, `@nestjs/jwt`, `@nestjs/passport`, `@nestjs/typeorm`, `@nestjs/throttler`, `@nestjs/config`, `@nestjs/swagger`, `passport`, `passport-jwt`, `bcrypt`, `typeorm`, `pg`, `@stellar/stellar-sdk`, `fast-check`, `class-validator`, `class-transformer`
  - Create the directory structure from the design: `src/auth/`, `src/users/`, `src/voting/`, `src/stellar/`, `src/common/filters/`, `src/common/health/`
  - Create stub `app.module.ts` and `main.ts` that compile without errors
  - _Requirements: 12.1_

- [ ] 9. Implement global infrastructure
  - [x] 9.1 Implement `ConfigModule` setup in `app.module.ts`
    - Load `JWT_SECRET`, `DATABASE_URL`, `CONTRACT_ID`, `SOROBAN_RPC_URL`, `ENCRYPTION_KEY`, `VOTE_RATE_LIMIT_PER_MINUTE` from environment
    - Validate `ENCRYPTION_KEY` is a 64-character hex string at startup; throw descriptive error if invalid or absent
    - _Requirements: 6.7, 8.7, 12.4_
  - [x] 9.2 Implement global `HttpExceptionFilter` in `src/common/filters/http-exception.filter.ts`
    - Catch all exceptions; return JSON with `statusCode`, `message`, `timestamp`
    - Register as global filter in `main.ts`
    - _Requirements: 12.2_
  - [ ]\* 9.3 Write property test for Property 22: Global exception filter produces structured responses
    - **Property 22: Global exception filter produces structured responses**
    - **Validates: Requirements 12.2**
  - [x] 9.4 Register global `ValidationPipe` in `main.ts`
    - Options: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`
    - _Requirements: 12.3_
  - [x] 9.5 Implement `HealthController` at `GET /health` returning `{ status: 'ok' }`
    - _Requirements: 12.5_
  - [x] 9.6 Enable CORS for all origins in development mode in `main.ts`
    - _Requirements: 12.6_

- [x] 10. Implement `UsersModule`
  - [x] 10.1 Create `User` entity in `src/users/entities/user.entity.ts`
    - Columns: `id` (uuid PK), `username` (varchar 64, unique), `passwordHash` (varchar 255), `publicKey` (varchar 64), `encryptedPrivateKey` (text), `createdAt` (timestamptz)
    - _Requirements: 6.1, 6.3_
  - [x] 10.2 Implement `UsersService` with `create`, `findByUsername`, `findById`
    - Use TypeORM repository injection
    - _Requirements: 6.1, 6.4_
  - [x] 10.3 Wire `UsersModule` with `TypeOrmModule.forFeature([User])` and export `UsersService`
    - _Requirements: 12.1_

- [ ] 11. Implement `StellarModule` — keypair and encryption
  - [x] 11.1 Implement `generateKeypair`, `encryptPrivateKey`, `decryptPrivateKey` in `StellarService`
    - `generateKeypair`: use `Keypair.random()` from `@stellar/stellar-sdk`
    - `encryptPrivateKey` / `decryptPrivateKey`: AES-256-GCM using `ENCRYPTION_KEY`; store as `<iv_hex>:<ciphertext_hex>:<authTag_hex>`
    - Validate `ENCRYPTION_KEY` length (64 hex chars) on service init; throw if invalid
    - _Requirements: 6.3, 6.7_
  - [ ]\* 11.2 Write property test for Property 16: Private key encryption round-trip
    - **Property 16: Private key encryption round-trip**
    - **Validates: Requirements 6.3**

- [ ] 12. Implement `AuthModule`
  - [x] 12.1 Create `RegisterDto` and `LoginDto` with `class-validator` decorators as specified in the design
    - _Requirements: 6.5, 7.1_
  - [x] 12.2 Implement `AuthService.register`
    - Check for duplicate username via `UsersService.findByUsername`; throw `ConflictException` (409) if found
    - Hash password with `bcrypt` at cost factor 10
    - Generate Stellar keypair via `StellarService.generateKeypair`
    - Encrypt private key via `StellarService.encryptPrivateKey`
    - Persist user via `UsersService.create`
    - Sign and return JWT containing `{ sub: user.id, publicKey }`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6_
  - [ ]\* 12.3 Write property test for Property 14: Registration produces valid keypair and JWT
    - **Property 14: Registration produces valid keypair and JWT**
    - **Validates: Requirements 6.1, 6.6**
  - [ ]\* 12.4 Write property test for Property 15: Password hashing uses bcrypt cost ≥ 10
    - **Property 15: Password hashing uses bcrypt cost ≥ 10**
    - **Validates: Requirements 6.2**
  - [ ]\* 12.5 Write property test for Property 17: Short password is rejected
    - **Property 17: Short password is rejected**
    - **Validates: Requirements 6.5**
  - [x] 12.6 Implement `AuthService.login`
    - Look up user by username; return 401 if not found
    - Compare password with `bcrypt.compare`; return 401 if mismatch
    - Return signed JWT
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [ ]\* 12.7 Write property test for Property 18: Login with valid credentials returns JWT
    - **Property 18: Login with valid credentials returns JWT**
    - **Validates: Requirements 7.1**
  - [ ]\* 12.8 Write property test for Property 19: Login with wrong password returns 401
    - **Property 19: Login with wrong password returns 401**
    - **Validates: Requirements 7.3**
  - [x] 12.9 Implement `JwtStrategy` and `JwtAuthGuard`
    - Strategy extracts `sub` and `publicKey` from JWT payload
    - Guard applied to protected routes
    - _Requirements: 7.4, 7.5, 7.6_
  - [x] 12.10 Implement `AuthService.getProfile` and `GET /auth/me` endpoint
    - Return user profile (id, username, publicKey) for authenticated user
    - Return 401 without valid JWT
    - _Requirements: 7.5, 7.6_
  - [ ]\* 12.11 Write property test for Property 20: Auth/me returns profile for valid JWT
    - **Property 20: Auth/me returns profile for valid JWT**
    - **Validates: Requirements 7.5**
  - [x] 12.12 Implement `POST /auth/register` and `POST /auth/login` controller endpoints
    - Apply `ValidationPipe` to DTOs; wire to `AuthService`
    - _Requirements: 6.1, 6.4, 6.5, 7.1, 7.2, 7.3_

- [ ] 13. Checkpoint — auth and users
  - Ensure all auth and users unit tests pass (`jest --runInBand`); ask the user if questions arise.

- [ ] 14. Implement `StellarModule` — transaction relay and network queries
  - [x] 14.1 Implement `StellarService.buildAndSubmit(secretKey, contractFn, args)`
    - Load `CONTRACT_ID` and `SOROBAN_RPC_URL` from config
    - Build `InvokeContractOperation` using `@stellar/stellar-sdk`
    - Call `simulateTransaction`; throw `StellarSimulationError` (422) on simulation error
    - Extract return value from `simulationResult.result.retval` via `scValToNative` for functions that return a value
    - Call `assembleTransaction`, sign with `Keypair.fromSecret(secretKey)`, submit
    - Throw `StellarSubmissionError` (502) on submission error; return `txHash` on success
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  - [x] 14.2 Implement `StellarService.getAccount`, `getTransaction`, `getNetworkStatus`, `fundTestnet`
    - Use Horizon SDK for account and transaction queries
    - Return 404 for unknown public key
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 14.3 Implement `StellarController` with endpoints:
    - `GET /stellar/account/:publicKey`
    - `GET /stellar/transaction/:txHash`
    - `GET /stellar/network-status`
    - `POST /stellar/fund-testnet`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 14.4 Define `StellarSimulationError` and `StellarSubmissionError` typed exception classes
    - `StellarSimulationError` extends `UnprocessableEntityException`
    - `StellarSubmissionError` extends `BadGatewayException`
    - _Requirements: 8.3, 8.6_

- [ ] 15. Implement `VotingModule` skeleton
  - [x] 15.1 Create `CreateElectionDto` and `CastVoteDto` with `class-validator` decorators as specified in the design
    - _Requirements: 9.4, 10.1_
  - [x] 15.2 Implement `VotingService.createElection(userId, dto)`
    - Fetch user via `UsersService.findById`; decrypt private key
    - Build `args` array using `nativeToScVal` as shown in the design
    - Call `StellarService.buildAndSubmit` with `"create_election"` and extract `electionId` from return value
    - Return `{ electionId, txHash }`
    - Add Swagger custodial warning decorator on the endpoint
    - _Requirements: 9.1, 9.2, 9.3, 8.8_
  - [ ]\* 15.3 Write property test for Property 21: Voting API input validation
    - **Property 21: Voting API input validation**
    - **Validates: Requirements 9.4**
  - [x] 15.4 Implement `VotingService.castVote(userId, dto)`
    - Fetch user; decrypt private key
    - Build `args` using `nativeToScVal` as shown in the design
    - Call `StellarService.buildAndSubmit` with `"cast_vote"`
    - Map `DuplicateVote` contract error → 409; `ElectionClosed` → 422
    - Return `{ txHash }`
    - Add Swagger custodial warning decorator on the endpoint
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 8.8_
  - [x] 15.5 Configure `ThrottlerModule` in `VotingModule` (or `AppModule`)
    - Read `VOTE_RATE_LIMIT_PER_MINUTE` from env (default 10); window 60 seconds
    - Apply `ThrottlerGuard` on `POST /voting/cast` keyed by authenticated user ID
    - Return 429 with `Retry-After` header when limit exceeded
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
  - [ ]\* 15.6 Write property test for Property 23: Rate limit enforced on vote casting
    - **Property 23: Rate limit enforced on vote casting**
    - **Validates: Requirements 13.1, 13.2, 13.4**
  - [x] 15.7 Implement `VotingController` with `POST /voting/elections` and `POST /voting/cast`
    - Apply `JwtAuthGuard` on both endpoints
    - Return 401 without valid JWT
    - _Requirements: 9.1, 9.3, 10.1, 10.3_

- [x] 16. Wire all modules together in `AppModule`
  - Import `ConfigModule` (global), `TypeOrmModule.forRootAsync`, `AuthModule`, `UsersModule`, `StellarModule`, `VotingModule`, `ThrottlerModule`
  - Register global `HttpExceptionFilter` and `ValidationPipe` in `main.ts`
  - Ensure `StellarModule` and `UsersModule` are exported and importable by `AuthModule` and `VotingModule`
  - _Requirements: 12.1, 12.2, 12.3, 12.4_

- [x] 17. Final checkpoint — full backend
  - Ensure all backend tests pass (`jest --runInBand`); ensure `cargo test` still passes; ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `proptest` (Rust contract) and `fast-check` (TypeScript backend), minimum 100 iterations each
- The following endpoints are intentionally out of scope and left for contributors: `GET /voting/my-votes`, `GET /voting/elections`, `GET /voting/elections/:id`, `PATCH /voting/elections/:id/open|close`, `GET /voting/verify/:txHash`
