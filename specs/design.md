# Design Document

## Overview

StellarVote is a decentralized voting platform composed of two primary layers:

1. **Soroban Smart Contract (Rust)** — all voting logic lives on-chain: election creation, ballot casting, tally tracking, and double-vote prevention. The contract is the source of truth.
2. **NestJS REST API (TypeScript)** — a signing relay that authenticates users, manages encrypted Stellar keypairs, builds Soroban transactions, and submits them to the network on behalf of users.

The initial 30% implementation covers the full smart contract, JWT authentication, user/keypair management, the Stellar transaction relay pipeline, and a basic voting API skeleton. The design is intentionally modular so open-source contributors can extend it without touching core infrastructure.

> **Custodial signing model**: The backend operates as a custodial signing relay — it stores encrypted private keys on behalf of users and signs transactions server-side. This is a deliberate trade-off for UX simplicity in the initial implementation. Non-custodial signing (where the private key never leaves the client) is a planned roadmap item. Swagger/OpenAPI decorators on the transaction relay endpoints (`POST /voting/elections`, `POST /voting/cast`) must include a visible custodial warning referencing this roadmap item.

```mermaid
graph TD
    Client -->|REST| NestJS_API
    NestJS_API -->|simulate/submit| Soroban_RPC
    NestJS_API -->|Horizon queries| Horizon_API
    Soroban_RPC -->|executes| Soroban_Contract
    NestJS_API -->|read/write| PostgreSQL
```

---

## Architecture

### High-Level Flow

```mermaid
sequenceDiagram
    participant Client
    participant API as NestJS API
    participant DB as PostgreSQL
    participant RPC as Soroban RPC

    Client->>API: POST /auth/register
    API->>DB: Create user + store encrypted keypair
    API-->>Client: { publicKey, accessToken }

    Client->>API: POST /voting/cast (JWT)
    API->>DB: Fetch user + decrypt private key
    API->>RPC: simulateTransaction
    RPC-->>API: resource footprint + fee
    API->>RPC: submitTransaction (signed)
    RPC-->>API: txHash
    API-->>Client: { txHash }
```

### Module Dependency Graph

```mermaid
graph LR
    AppModule --> AuthModule
    AppModule --> VotingModule
    AppModule --> StellarModule
    AppModule --> UsersModule
    AppModule --> ConfigModule
    AuthModule --> UsersModule
    AuthModule --> StellarModule
    VotingModule --> StellarModule
    VotingModule --> UsersModule
```

### Smart Contract Architecture

The Soroban contract is a single Rust crate compiled to WASM. It uses Soroban's persistent and instance storage tiers:

- **Instance storage** — admin address, election counter (small, always loaded)
- **Persistent storage** — election structs, vote records, tally maps (large, loaded on demand)

All mutating functions require the caller to pass their address and authorize via `require_auth()`.

---

## Implementation Scope

| Initial Implementation (30%)                                                          | Open for Contributors                                     |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Full Soroban smart contract (all 8 functions)                                         | Vote history endpoint (`GET /voting/my-votes`)            |
| AuthModule: register, login, JWT, keypair generation                                  | Election listing endpoint (`GET /voting/elections`)       |
| UsersModule: user entity, encrypted keypair storage                                   | Election detail endpoint (`GET /voting/elections/:id`)    |
| StellarModule: transaction relay pipeline, account/network queries                    | Election lifecycle endpoints (open/close)                 |
| VotingModule skeleton: create election + cast vote                                    | Vote verification endpoint (`GET /voting/verify/:txHash`) |
| Global infrastructure: exception filter, validation pipe, ConfigModule, rate limiting | Non-custodial signing (client-side key management)        |
| Contract property-based tests (proptest)                                              | Token-weighted voting                                     |
| Backend property-based tests (fast-check)                                             | Multi-sig election authority                              |
| Health endpoint                                                                       | IPFS metadata integration                                 |

---

## Components and Interfaces

### Smart Contract Public Interface

```rust
pub trait VotingContractTrait {
    fn initialize(env: Env, admin: Address) -> Result<(), ContractError>;
    fn create_election(env: Env, creator: Address, title: String, candidates: Vec<String>) -> Result<u32, ContractError>;
    fn open_election(env: Env, caller: Address, election_id: u32) -> Result<(), ContractError>;
    fn close_election(env: Env, caller: Address, election_id: u32) -> Result<(), ContractError>;
    fn cast_vote(env: Env, voter: Address, election_id: u32, candidate_index: u32) -> Result<(), ContractError>;
    fn get_election(env: Env, election_id: u32) -> Result<Election, ContractError>;
    fn get_results(env: Env, election_id: u32) -> Result<Map<u32, u32>, ContractError>;
    fn has_voted(env: Env, election_id: u32, voter: Address) -> bool;
}
```

### Contract Error Types

```rust
#[contracterror]
pub enum ContractError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    ElectionNotFound = 4,
    // 5 reserved
    ElectionNotOpen = 6,
    ElectionClosed = 7,      // cast_vote on a closed election, or close_election on non-open
    CandidateOutOfRange = 8,
    DuplicateVote = 9,
    EmptyCandidates = 10,
    TitleTooLong = 11,
    TooManyCandidates = 12,
    AlreadyOpen = 13,        // open_election called on an already-open election
}
```

### Contract Events

```rust
// Emitted on create_election
env.events().publish(("election", "created"), (election_id, title));

// Emitted on open_election
env.events().publish(("election", "opened"), election_id);

// Emitted on close_election
env.events().publish(("election", "closed"), election_id);

// Emitted on cast_vote
env.events().publish(("vote", "voted"), (election_id, voter));
```

### NestJS Module Structure

```
src/
├── app.module.ts
├── main.ts
├── auth/
│   ├── auth.module.ts
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── jwt.strategy.ts
│   ├── dto/
│   │   ├── register.dto.ts
│   │   └── login.dto.ts
│   └── guards/
│       └── jwt-auth.guard.ts
├── users/
│   ├── users.module.ts
│   ├── users.service.ts
│   └── entities/
│       └── user.entity.ts
├── voting/
│   ├── voting.module.ts
│   ├── voting.controller.ts
│   ├── voting.service.ts
│   └── dto/
│       ├── create-election.dto.ts
│       └── cast-vote.dto.ts
├── stellar/
│   ├── stellar.module.ts
│   ├── stellar.service.ts
│   └── stellar.controller.ts
└── common/
    ├── filters/
    │   └── http-exception.filter.ts
    └── health/
        └── health.controller.ts
```

### Service Interfaces

**AuthService**

- `register(dto: RegisterDto): Promise<{ publicKey: string; accessToken: string }>`
- `login(dto: LoginDto): Promise<{ accessToken: string }>`
- `getProfile(userId: string): Promise<UserProfile>`

**UsersService**

- `create(username: string, passwordHash: string, publicKey: string, encryptedPrivateKey: string): Promise<User>`
- `findByUsername(username: string): Promise<User | null>`
- `findById(id: string): Promise<User | null>`

**StellarService**

- `generateKeypair(): { publicKey: string; secretKey: string }`
- `encryptPrivateKey(secretKey: string): string`
- `decryptPrivateKey(encrypted: string): string`
- `buildAndSubmit(secretKey: string, contractFn: string, args: xdr.ScVal[]): Promise<string>`
- `getAccount(publicKey: string): Promise<AccountInfo>`
- `getTransaction(txHash: string): Promise<TransactionInfo>`
- `getNetworkStatus(): Promise<NetworkStatus>`
- `fundTestnet(publicKey: string): Promise<unknown>`

**VotingService**

- `createElection(userId: string, dto: CreateElectionDto): Promise<{ electionId: number; txHash: string }>`
- `castVote(userId: string, dto: CastVoteDto): Promise<{ txHash: string }>`

#### ScVal Construction Examples

`StellarService.buildAndSubmit` accepts an `xdr.ScVal[]` args array. The caller is responsible for converting TypeScript values to the correct Soroban XDR types using `nativeToScVal` from `@stellar/stellar-sdk`. The `type` hint must match the contract's expected Soroban type exactly.

**`castVote` args construction:**

```typescript
// Inside VotingService.castVote
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";

const args: xdr.ScVal[] = [
  nativeToScVal(voter.publicKey, { type: "address" }), // voter: Address
  nativeToScVal(dto.electionId, { type: "u32" }), // election_id: u32
  nativeToScVal(dto.candidateIndex, { type: "u32" }), // candidate_index: u32
];
const txHash = await this.stellarService.buildAndSubmit(
  secretKey,
  "cast_vote",
  args,
);
```

**`createElection` args construction:**

```typescript
// Inside VotingService.createElection
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";

const args: xdr.ScVal[] = [
  nativeToScVal(creator.publicKey, { type: "address" }), // creator: Address
  nativeToScVal(dto.title, { type: "string" }), // title: String
  nativeToScVal(dto.candidates, {
    type: "vec",
    value: dto.candidates.map((c) => nativeToScVal(c, { type: "string" })),
  }),
  // candidates: Vec<String>
];
const { electionId, txHash } = await this.stellarService.buildAndSubmit(
  secretKey,
  "create_election",
  args,
);
```

`nativeToScVal` handles the XDR type mapping automatically. Mismatched type hints (e.g. passing `'u64'` for a `u32` parameter) will cause the Soroban simulation to fail with a type error.

---

**VotingModule** uses `@nestjs/throttler` to enforce per-user rate limiting on `POST /voting/cast`. The `ThrottlerModule` is configured with the `VOTE_RATE_LIMIT_PER_MINUTE` environment variable (default: 10 requests per 60-second window). The `ThrottlerGuard` is applied at the controller level and keyed by the authenticated user's ID so one user's limit does not affect others. When the limit is exceeded the guard returns a 429 Too Many Requests response with a `Retry-After` header before any transaction is built or submitted.

---

## Data Models

### Smart Contract Storage Keys

```rust
#[contracttype]
pub enum DataKey {
    Admin,
    ElectionCount,
    Election(u32),       // election_id -> Election
    Vote(u32, Address),  // (election_id, voter) -> candidate_index
    Tally(u32),          // election_id -> Map<u32, u32>
}
```

### Smart Contract Structs

```rust
#[contracttype]
pub enum ElectionState {
    Pending, // created, not yet opened
    Open,    // voting active
    Closed,  // permanently closed
}

#[contracttype]
#[derive(Clone)]
pub struct Election {
    pub id: u32,
    pub title: String,
    pub candidates: Vec<String>,
    pub state: ElectionState,
    pub creator: Address,
}
```

### Database Schema (TypeORM)

**users table**

| Column                | Type         | Constraints                   |
| --------------------- | ------------ | ----------------------------- |
| id                    | uuid         | PK, default gen_random_uuid() |
| username              | varchar(64)  | UNIQUE, NOT NULL              |
| password_hash         | varchar(255) | NOT NULL                      |
| public_key            | varchar(64)  | NOT NULL                      |
| encrypted_private_key | text         | NOT NULL                      |
| created_at            | timestamptz  | default now()                 |

```typescript
@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ unique: true, length: 64 })
  username: string;

  @Column({ length: 255 })
  passwordHash: string;

  @Column({ length: 64 })
  publicKey: string;

  @Column({ type: "text" })
  encryptedPrivateKey: string;

  @CreateDateColumn()
  createdAt: Date;
}
```

### API DTOs

```typescript
// RegisterDto
class RegisterDto {
  @IsString() @MinLength(1) username: string;
  @IsString() @MinLength(8) password: string;
}

// LoginDto
class LoginDto {
  @IsString() username: string;
  @IsString() password: string;
}

// CreateElectionDto
class CreateElectionDto {
  @IsString() @IsNotEmpty() title: string;
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) candidates: string[];
}

// CastVoteDto
class CastVoteDto {
  @IsInt() @Min(0) electionId: number;
  @IsInt() @Min(0) candidateIndex: number;
}
```

### JWT Payload

```typescript
interface JwtPayload {
  sub: string; // user UUID
  publicKey: string; // Stellar public key
  iat: number;
  exp: number;
}
```

### AES-256 Encryption

Private keys are encrypted using AES-256-GCM before storage. The encryption key is loaded from `ENCRYPTION_KEY` env var (32-byte value supplied as a 64-character hex string). Each encrypted value stores the IV prepended as hex: `<iv_hex>:<ciphertext_hex>`.

> **Startup validation**: `StellarService` (or the `ConfigModule` factory) validates `ENCRYPTION_KEY` at application startup. If the variable is absent or is not a valid 64-character hex string, the application throws a descriptive `Error` (e.g. `"ENCRYPTION_KEY must be a 64-character hex string"`) and refuses to start. This prevents silent misconfiguration from reaching production.

```typescript
// Encrypt
const iv = crypto.randomBytes(16);
const cipher = crypto.createCipheriv("aes-256-gcm", keyBuffer, iv);
const encrypted = Buffer.concat([
  cipher.update(secretKey, "utf8"),
  cipher.final(),
]);
const authTag = cipher.getAuthTag();
return `${iv.toString("hex")}:${encrypted.toString("hex")}:${authTag.toString("hex")}`;

// Decrypt
const [ivHex, encHex, tagHex] = stored.split(":");
const decipher = crypto.createDecipheriv(
  "aes-256-gcm",
  keyBuffer,
  Buffer.from(ivHex, "hex"),
);
decipher.setAuthTag(Buffer.from(tagHex, "hex"));
return decipher.update(Buffer.from(encHex, "hex")) + decipher.final("utf8");
```

### Stellar Transaction Relay Pipeline

```mermaid
sequenceDiagram
    participant Service as VotingService
    participant Stellar as StellarService
    participant RPC as Soroban RPC

    Service->>Stellar: buildAndSubmit(secretKey, fn, args)
    Stellar->>RPC: simulateTransaction(tx)
    alt simulation error
        RPC-->>Stellar: error
        Stellar-->>Service: throw StellarSimulationError (422)
    end
    RPC-->>Stellar: resourceFootprint + feeEstimate
    Stellar->>Stellar: assembleTransaction(tx, simulationResult)
    Stellar->>Stellar: sign(tx, keypair)
    Stellar->>RPC: submitTransaction(signedTx)
    alt submission error
        RPC-->>Stellar: error
        Stellar-->>Service: throw StellarSubmissionError (502)
    end
    RPC-->>Stellar: txHash
    Stellar-->>Service: txHash
```

> **Soroban return value extraction**: For contract functions that return a value (such as `create_election`, which returns the new `election_id: u32`), the return value is available in `simulationResult.result.retval` as an XDR-encoded `ScVal` — this happens during simulation, before transaction assembly. The backend calls `scValToNative(simulationResult.result.retval)` to decode it into a native TypeScript value. `cast_vote` returns `()` (unit), so no extraction is needed for that function. This decoded value (e.g. the new election ID) is captured before `assembleTransaction` is called and returned alongside the `txHash` after submission.

---

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Initialize stores admin

_For any_ valid Stellar address, calling `initialize(admin)` and then reading the stored admin from contract storage should return the same address.

**Validates: Requirements 1.1, 1.3**

---

### Property 2: Double-initialize is rejected

_For any_ contract that has already been initialized, calling `initialize` a second time with any address should return `AlreadyInitialized`.

**Validates: Requirements 1.2**

---

### Property 3: Election creation increments counter and emits event

_For any_ valid creator address, title (≤256 chars), and non-empty candidates list (≤100 items), calling `create_election` should return an ID equal to the previous `ElectionCount`, increment `ElectionCount` by 1, and emit a `created` event containing that ID and title.

**Validates: Requirements 2.1, 2.6**

---

### Property 4: Created election round-trip

_For any_ valid election creation inputs, calling `get_election` with the returned ID should produce a struct whose `title`, `candidates`, `creator`, and `id` fields match the inputs, and whose `state` field is `ElectionState::Pending`.

**Validates: Requirements 2.2, 5.1**

---

### Property 5: Initial tally is all zeros

_For any_ election created with N candidates, calling `get_results` immediately after creation should return a map where every candidate index from 0 to N-1 maps to 0.

**Validates: Requirements 2.7**

---

### Property 6: Input validation rejects invalid elections

_For any_ call to `create_election` with an empty candidates list, a title longer than 256 characters, or more than 100 candidates, the contract should return the appropriate error and leave `ElectionCount` unchanged.

**Validates: Requirements 2.3, 2.4, 2.5**

---

### Property 7: Open election lifecycle

_For any_ election in the `Pending` state, calling `open_election` with the creator address should transition `state` to `ElectionState::Open` and emit an `opened` event with the election ID. Calling `open_election` again on the now-`Open` election should return `AlreadyOpen`. Calling `open_election` on a `Closed` election should return `ElectionClosed`.

**Validates: Requirements 3.1, 3.3, 3.4, 3.5**

---

### Property 8: Close election lifecycle

_For any_ election in the `Open` state, calling `close_election` with the creator address should transition `state` to `ElectionState::Closed` and emit a `closed` event with the election ID. The transition is permanent: calling `close_election` again on the now-`Closed` election should return an error.

**Validates: Requirements 3.6, 3.8, 3.9**

---

### Property 9: Election authorization

_For any_ election and any address that is not the election's creator, both `open_election` and `close_election` should return `Unauthorized`.

**Validates: Requirements 3.2, 3.7**

---

### Property 10: Voting requires open election

_For any_ `cast_vote` call on an election that does not exist, is in `Pending` state, or is in `Closed` state, the contract should return an appropriate error (`ElectionNotFound`, `ElectionNotOpen`, or `ElectionClosed` respectively).

**Validates: Requirements 4.1, 4.7**

---

### Property 11: Out-of-range candidate is rejected

_For any_ open election with N candidates, calling `cast_vote` with a `candidate_index` >= N should return `CandidateOutOfRange`.

**Validates: Requirements 4.2**

---

### Property 12: Vote round-trip and duplicate prevention

_For any_ voter who casts a valid vote in an open election, `has_voted(election_id, voter)` should return `true` afterwards, and a second `cast_vote` by the same voter in the same election should return `DuplicateVote`.

**Validates: Requirements 4.3, 4.4, 5.5**

---

### Property 13: Tally increments on valid vote

_For any_ valid vote cast for candidate index C in election E, the tally for C in `get_results(E)` should increase by exactly 1.

**Validates: Requirements 4.5**

---

### Property 14: Registration produces valid keypair and JWT

_For any_ unique username and password of length ≥ 8, calling `POST /auth/register` should return a response containing a valid Stellar public key (starts with `G`, 56 chars) and a decodable JWT whose payload contains the user's ID and public key.

**Validates: Requirements 6.1, 6.6**

---

### Property 15: Password hashing uses bcrypt cost ≥ 10

_For any_ registered user, the stored `password_hash` should be a valid bcrypt hash string with a cost factor of at least 10 (i.e., the hash prefix is `$2b$10$` or higher).

**Validates: Requirements 6.2**

---

### Property 16: Private key encryption round-trip

_For any_ Stellar secret key, encrypting it with AES-256-GCM and then decrypting the result should produce the original secret key.

**Validates: Requirements 6.3**

---

### Property 17: Short password is rejected

_For any_ password string with length < 8, `POST /auth/register` should return a 400 Bad Request response and no user record should be created.

**Validates: Requirements 6.5**

---

### Property 18: Login with valid credentials returns JWT

_For any_ registered user, calling `POST /auth/login` with the correct username and password should return a JWT that is verifiable with the application's signing secret.

**Validates: Requirements 7.1**

---

### Property 19: Login with wrong password returns 401

_For any_ registered user, calling `POST /auth/login` with an incorrect password should return a 401 Unauthorized response.

**Validates: Requirements 7.3**

---

### Property 20: Auth/me returns profile for valid JWT

_For any_ registered user with a valid JWT, calling `GET /auth/me` should return a profile object containing the user's ID and public key.

**Validates: Requirements 7.5**

---

### Property 21: Voting API input validation

_For any_ `POST /voting/elections` request with a missing title or empty candidates array, the backend should return a 400 Bad Request response without invoking the Stellar relay.

**Validates: Requirements 9.4**

---

### Property 22: Global exception filter produces structured responses

_For any_ unhandled exception thrown during request processing, the global exception filter should produce a JSON response body containing `statusCode`, `message`, and `timestamp` fields.

**Validates: Requirements 12.2**

---

### Property 23: Rate limit enforced on vote casting

_For any_ authenticated user who sends more than `VOTE_RATE_LIMIT_PER_MINUTE` requests to `POST /voting/cast` within a 60-second window, every request beyond the threshold should receive a 429 Too Many Requests response with a `Retry-After` header, and no Stellar transaction should be built or submitted for those excess requests.

**Validates: Requirements 13.1, 13.2, 13.4**

---

## Error Handling

### Smart Contract Errors

All contract functions return `Result<T, ContractError>`. The `ContractError` enum is annotated with `#[contracterror]` so Soroban encodes it as an `ScError` in the XDR response. The backend inspects simulation and submission results for these error codes and maps them to HTTP status codes.

| ContractError       | HTTP Status | Scenario                               |
| ------------------- | ----------- | -------------------------------------- |
| AlreadyInitialized  | 409         | initialize called twice                |
| Unauthorized        | 403         | caller is not creator/admin            |
| ElectionNotFound    | 404         | election_id does not exist             |
| AlreadyOpen         | 409         | open_election on already-open election |
| ElectionNotOpen     | 422         | close called on non-open election      |
| ElectionClosed      | 422         | cast_vote on closed election           |
| CandidateOutOfRange | 400         | candidate_index >= candidates.length   |
| DuplicateVote       | 409         | voter already voted in this election   |
| EmptyCandidates     | 400         | create_election with empty candidates  |
| TitleTooLong        | 400         | title > 256 chars                      |
| TooManyCandidates   | 400         | candidates.length > 100                |

### Backend Error Handling

**Global Exception Filter** (`HttpExceptionFilter`) catches all exceptions and returns:

```json
{
  "statusCode": 422,
  "message": "Simulation failed: ...",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

**Stellar relay errors** are wrapped in typed exceptions:

- `StellarSimulationError` (extends `UnprocessableEntityException`) — thrown when Soroban RPC simulation fails
- `StellarSubmissionError` (extends `BadGatewayException`) — thrown when transaction submission fails
- Contract-specific errors are parsed from the simulation/submission result and mapped to the table above

**Validation errors** from the global `ValidationPipe` return 400 with field-level details:

```json
{
  "statusCode": 400,
  "message": ["candidates must be an array", "title should not be empty"],
  "error": "Bad Request"
}
```

**Rate limiting errors** — when a user exceeds `VOTE_RATE_LIMIT_PER_MINUTE` requests to `POST /voting/cast` within a 60-second window, `ThrottlerGuard` short-circuits the request pipeline and returns a 429 Too Many Requests response with a `Retry-After` header. No transaction is built or submitted. The global exception filter formats the response body consistently with other errors (`statusCode`, `message`, `timestamp`).

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. They are complementary:

- **Unit tests** verify specific examples, integration points, and error conditions
- **Property tests** verify universal properties across randomly generated inputs

### Smart Contract Tests (Rust)

Use the Soroban test SDK (`soroban_sdk::testutils`) for unit and property tests.

For property-based testing, use the **`proptest`** crate.

Each property test runs a minimum of **100 iterations**.

**Unit test examples:**

- `test_initialize_sets_election_count_to_zero` — verifies Property 1.4 (example)
- `test_get_election_not_found` — verifies 5.2 edge case
- `test_open_already_open_election_fails` — verifies 3.3 edge case
- `test_cast_vote_on_closed_election_fails` — verifies 4.7 edge case

**Property tests:**

```rust
// Feature: stellar-vote, Property 1: Initialize stores admin
proptest! {
    fn prop_initialize_stores_admin(address in arb_address()) { ... }
}

// Feature: stellar-vote, Property 3: Election creation increments counter and emits event
proptest! {
    fn prop_create_election_increments_counter(
        title in arb_title(),
        candidates in arb_candidates()
    ) { ... }
}

// Feature: stellar-vote, Property 4: Created election round-trip
proptest! {
    fn prop_get_election_round_trip(
        title in arb_title(),
        candidates in arb_candidates()
    ) { ... }
}

// Feature: stellar-vote, Property 5: Initial tally is all zeros
proptest! {
    fn prop_initial_tally_all_zeros(candidates in arb_candidates()) { ... }
}

// Feature: stellar-vote, Property 6: Input validation rejects invalid elections
proptest! {
    fn prop_invalid_election_inputs_rejected(input in arb_invalid_election_input()) { ... }
}

// Feature: stellar-vote, Property 9: Election authorization
proptest! {
    fn prop_non_creator_cannot_open_or_close(non_creator in arb_address()) { ... }
}

// Feature: stellar-vote, Property 12: Vote round-trip and duplicate prevention
proptest! {
    fn prop_vote_round_trip_and_duplicate_rejected(voter in arb_address(), candidate in arb_candidate_index()) { ... }
}

// Feature: stellar-vote, Property 13: Tally increments on valid vote
proptest! {
    fn prop_tally_increments_on_vote(candidate_index in arb_candidate_index()) { ... }
}
```

### Backend Tests (TypeScript / NestJS)

Use **Jest** for unit and integration tests. Use **`fast-check`** for property-based tests.

Each property test runs a minimum of **100 iterations** (configured via `fc.assert(fc.property(...), { numRuns: 100 })`).

**Unit test examples:**

- `AuthController > POST /auth/register > returns 409 on duplicate username`
- `AuthController > POST /auth/login > returns 401 on unknown username`
- `AuthController > GET /auth/me > returns 401 without JWT`
- `VotingController > POST /voting/cast > returns 409 on duplicate vote`
- `VotingController > POST /voting/cast > returns 422 on closed election`
- `StellarService > buildAndSubmit > returns 422 on simulation error`
- `StellarService > buildAndSubmit > returns 502 on submission error`
- `HealthController > GET /health > returns 200`

**Property tests:**

```typescript
// Feature: stellar-vote, Property 14: Registration produces valid keypair and JWT
it('prop: register returns valid publicKey and JWT', async () => {
  await fc.assert(fc.asyncProperty(
    fc.string({ minLength: 1 }), fc.string({ minLength: 8 }),
    async (username, password) => { ... }
  ), { numRuns: 100 });
});

// Feature: stellar-vote, Property 16: Private key encryption round-trip
it('prop: encrypt then decrypt returns original key', () => {
  fc.assert(fc.property(
    fc.string({ minLength: 56, maxLength: 56 }),
    (secretKey) => { ... }
  ), { numRuns: 100 });
});

// Feature: stellar-vote, Property 17: Short password is rejected
it('prop: password shorter than 8 chars returns 400', async () => {
  await fc.assert(fc.asyncProperty(
    fc.string({ maxLength: 7 }),
    async (shortPassword) => { ... }
  ), { numRuns: 100 });
});

// Feature: stellar-vote, Property 21: Voting API input validation
it('prop: missing title or empty candidates returns 400', async () => {
  await fc.assert(fc.asyncProperty(
    arb_invalid_election_dto(),
    async (dto) => { ... }
  ), { numRuns: 100 });
});

// Feature: stellar-vote, Property 22: Global exception filter produces structured responses
it('prop: any thrown error produces statusCode/message/timestamp', async () => {
  await fc.assert(fc.asyncProperty(
    arb_error(),
    async (err) => { ... }
  ), { numRuns: 100 });
});

// Feature: stellar-vote, Property 23: Rate limit enforced on vote casting
it('prop: requests beyond rate limit threshold return 429 with Retry-After', async () => {
  // VOTE_RATE_LIMIT_PER_MINUTE is set to 3 in test config
  // fc.integer generates the number of requests ABOVE the threshold
  // Each excess request must return 429 with Retry-After header
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: 1, max: 20 }), // requests over threshold
    async (excess) => { ... }
  ), { numRuns: 100 });
});
```

### Test Configuration

- Smart contract tests: `cargo test` in the contract crate
- Backend tests: `jest --runInBand` (single execution, no watch mode)
- Property test iterations: minimum 100 per property
- Mocking: `@nestjs/testing` + Jest mocks for StellarService in controller tests; no real RPC calls in unit tests
