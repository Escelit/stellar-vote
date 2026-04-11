# Requirements Document

## Introduction

StellarVote is a decentralized, tamper-proof voting platform built on the Stellar blockchain using Soroban smart contracts. All voting logic — election creation, ballot casting, tally tracking, and double-vote prevention — executes on-chain. A NestJS REST API backend acts as a signing relay: it authenticates users, manages Stellar keypairs, builds and signs Soroban transactions, and submits them to the network. The initial 30% implementation provides the foundational smart contract, authentication, user management, Stellar integration, and a basic voting skeleton that open-source contributors can extend.

## Glossary

- **System**: The StellarVote platform as a whole (backend + smart contract)
- **Backend**: The NestJS REST API application
- **Contract**: The Soroban smart contract deployed on the Stellar network
- **Voter**: An authenticated user who casts a ballot in an election
- **Creator**: An authenticated user who creates and manages elections
- **Admin**: The address that initialized the Contract; has platform-level authority
- **Election**: An on-chain voting event with a title, candidate list, and lifecycle state
- **Candidate**: A named option within an Election, identified by a zero-based index
- **Ballot**: An immutable on-chain record linking a Voter address to a Candidate index within an Election
- **Tally**: The on-chain mapping of Candidate index to vote count for an Election
- **Keypair**: A Stellar Ed25519 public/private key pair assigned to a Voter account
- **JWT**: A JSON Web Token issued by the Backend to authenticate API requests
- **Soroban_RPC**: The Soroban RPC endpoint used to simulate and submit transactions
- **Transaction_Hash**: The unique identifier of a submitted Stellar transaction, returned as a vote receipt
- **Election_ID**: A unique u32 identifier assigned to each Election by the Contract
- **ElectionCount**: An on-chain counter tracking the total number of Elections created
- **Election_State**: The lifecycle state of an Election stored as an on-chain `ElectionState` enum field (`state`) on the `Election` struct — one of: `pending` (created, not yet opened), `open` (voting active), `closed` (permanently closed). The `Election` struct uses `state: ElectionState` rather than a boolean flag.

---

## Requirements

### Requirement 1: Smart Contract Initialization

**User Story:** As an Admin, I want to initialize the Contract with an admin address, so that platform-level authority is established on-chain before any elections are created.

#### Acceptance Criteria

1. THE Contract SHALL expose an `initialize(admin)` function that stores the Admin address on-chain.
2. WHEN `initialize` is called, THE Contract SHALL read persistent contract storage and, IF an Admin address is already present, THEN THE Contract SHALL return an `AlreadyInitialized` error without modifying any state. This check MUST be performed on-chain within the contract function body, not enforced solely by the caller.
3. THE Contract SHALL store the Admin address in persistent contract storage.
4. THE Contract SHALL initialize ElectionCount to 0 on first call.

---

### Requirement 2: Election Creation

**User Story:** As a Creator, I want to create an election with a title and candidate list, so that Voters can cast ballots for the defined options.

#### Acceptance Criteria

1. WHEN `create_election(creator, title, candidates)` is called, THE Contract SHALL assign a new Election_ID by incrementing ElectionCount and store the Election on-chain.
2. THE Contract SHALL store the Election with fields: id, title, candidates list, `state` set to `pending`, and creator address.
3. WHEN `create_election` is called with an empty candidates list, THE Contract SHALL return an error.
4. WHEN `create_election` is called with a title exceeding 256 characters, THE Contract SHALL return an error.
5. WHEN `create_election` is called with more than 100 candidates, THE Contract SHALL return an error.
6. WHEN an Election is successfully created, THE Contract SHALL emit a `created` event containing the Election_ID and title.
7. THE Contract SHALL initialize the Tally for the new Election with a count of 0 for each Candidate index.

---

### Requirement 3: Election Lifecycle Management

**User Story:** As a Creator, I want to open and close my election, so that I can control the voting window.

#### Acceptance Criteria

1. WHEN `open_election(caller, election_id)` is called by the Creator of the Election, THE Contract SHALL transition the Election's `state` field from `pending` to `open`.
2. WHEN `open_election` is called by an address that is not the Election's Creator, THE Contract SHALL return an authorization error.
3. WHEN `open_election` is called on an Election whose `state` is `open`, THE Contract SHALL return an `AlreadyOpen` error.
4. WHEN `open_election` is called on an Election whose `state` is `closed`, THE Contract SHALL return an `ElectionClosed` error.
5. WHEN an Election is successfully opened, THE Contract SHALL emit an `opened` event containing the Election_ID.
6. WHEN `close_election(caller, election_id)` is called by the Creator of the Election, THE Contract SHALL transition the Election's `state` field from `open` to `closed` permanently.
7. WHEN `close_election` is called by an address that is not the Election's Creator, THE Contract SHALL return an authorization error.
8. WHEN `close_election` is called on an Election whose `state` is not `open`, THE Contract SHALL return an error.
9. WHEN an Election is successfully closed, THE Contract SHALL emit a `closed` event containing the Election_ID.

---

### Requirement 4: Ballot Casting

**User Story:** As a Voter, I want to cast a ballot for a candidate in an open election, so that my vote is recorded immutably on-chain.

#### Acceptance Criteria

1. WHEN `cast_vote(voter, election_id, candidate_index)` is called, THE Contract SHALL verify the Election exists and is open before recording the Ballot.
2. WHEN `cast_vote` is called with a candidate_index that does not correspond to a valid Candidate in the Election, THE Contract SHALL return an error.
3. WHEN `cast_vote` is called by a Voter who has already voted in the specified Election, THE Contract SHALL return a duplicate-vote error.
4. WHEN a valid `cast_vote` call is processed, THE Contract SHALL store a Vote record keyed by (election_id, voter_address) mapping to the candidate_index.
5. WHEN a valid `cast_vote` call is processed, THE Contract SHALL increment the Tally count for the specified candidate_index by 1.
6. WHEN a valid `cast_vote` call is processed, THE Contract SHALL emit a `voted` event containing the Election_ID and voter address.
7. WHILE an Election is closed, THE Contract SHALL reject all `cast_vote` calls with an election-closed error.

---

### Requirement 5: On-Chain Data Queries

**User Story:** As any user, I want to read election metadata, results, and voter status from the chain, so that I can independently verify any election outcome.

#### Acceptance Criteria

1. WHEN `get_election(election_id)` is called, THE Contract SHALL return the Election struct containing id, title, candidates list, `state` (ElectionState enum), and creator address.
2. WHEN `get_election` is called with an Election_ID that does not exist, THE Contract SHALL return an error.
3. WHEN `get_results(election_id)` is called, THE Contract SHALL return the Tally mapping of candidate_index to vote_count for the specified Election.
4. WHEN `get_results` is called with an Election_ID that does not exist, THE Contract SHALL return an error.
5. WHEN `has_voted(election_id, voter)` is called, THE Contract SHALL return true if a Vote record exists for the (election_id, voter_address) key, and false otherwise.

---

### Requirement 6: User Registration and Keypair Management

**User Story:** As a new user, I want to register an account, so that I receive a JWT and a Stellar keypair that I can use to participate in elections.

#### Acceptance Criteria

1. WHEN `POST /auth/register` is called with a unique username and password, THE Backend SHALL create a user record and generate a new Stellar Keypair for the account.
2. THE Backend SHALL store the hashed password using bcrypt with a minimum cost factor of 10.
3. THE Backend SHALL store the Keypair's private key encrypted at rest using AES-256. The AES-256 encryption key MUST be loaded from the `ENCRYPTION_KEY` environment variable, which MUST be a 32-byte value supplied as a 64-character hex string.
4. WHEN `POST /auth/register` is called with a username that already exists, THE Backend SHALL return a 409 Conflict response.
5. WHEN `POST /auth/register` is called with a password shorter than 8 characters, THE Backend SHALL return a 400 Bad Request response.
6. WHEN registration succeeds, THE Backend SHALL return the user's public key and a signed JWT with a configurable expiry.
7. WHEN the `ENCRYPTION_KEY` environment variable is absent or is not a valid 64-character hex string at application startup, THE Backend SHALL fail to start and SHALL emit a descriptive error message identifying the misconfiguration. Key rotation is out of scope for the initial implementation but SHOULD be considered by contributors in a future iteration.

---

### Requirement 7: Authentication

**User Story:** As a registered user, I want to log in with my credentials, so that I receive a JWT to authenticate subsequent API requests.

#### Acceptance Criteria

1. WHEN `POST /auth/login` is called with valid credentials, THE Backend SHALL return a signed JWT containing the user's ID and public key.
2. WHEN `POST /auth/login` is called with an unrecognized username, THE Backend SHALL return a 401 Unauthorized response.
3. WHEN `POST /auth/login` is called with an incorrect password, THE Backend SHALL return a 401 Unauthorized response.
4. THE Backend SHALL sign JWTs using the HS256 algorithm with a secret loaded from environment configuration.
5. WHEN `GET /auth/me` is called with a valid JWT in the Authorization header, THE Backend SHALL return the authenticated user's profile.
6. WHEN `GET /auth/me` is called without a valid JWT, THE Backend SHALL return a 401 Unauthorized response.

---

### Requirement 8: Stellar Transaction Relay

**User Story:** As the Backend, I want to build, simulate, sign, and submit Soroban transactions on behalf of authenticated users, so that Voters interact with the Contract without managing raw Stellar operations themselves.

> **Custodial signing note**: The Backend operates as a custodial signing relay — it stores encrypted private keys on behalf of users and signs transactions server-side. This is a deliberate trade-off for UX simplicity in the initial implementation. Non-custodial signing (where the private key never leaves the client) is a planned roadmap item.

#### Acceptance Criteria

1. WHEN a voting action is initiated, THE Backend SHALL build a Soroban transaction invoking the appropriate Contract function with the correct parameters.
2. BEFORE submitting any transaction, THE Backend SHALL simulate the transaction via Soroban_RPC to obtain the resource footprint and fee estimate.
3. IF the simulation returns an error, THEN THE Backend SHALL return a 422 Unprocessable Entity response containing the simulation error detail.
4. WHEN a transaction is ready for submission, THE Backend SHALL sign it with the Voter's decrypted private key.
5. WHEN a transaction is successfully submitted, THE Backend SHALL return the Transaction_Hash to the caller.
6. IF the Stellar network returns a submission error, THEN THE Backend SHALL return a 502 Bad Gateway response containing the network error detail.
7. THE Backend SHALL load the Contract ID and Soroban_RPC URL from environment configuration.
8. THE Backend's API documentation (Swagger/OpenAPI) SHALL include a visible warning on the transaction relay endpoints stating that this is a custodial implementation and that non-custodial signing is a planned roadmap item.

---

### Requirement 9: Election Creation via API

**User Story:** As a Creator, I want to call a REST endpoint to create an election, so that the Backend relays the on-chain transaction on my behalf.

#### Acceptance Criteria

1. WHEN `POST /voting/elections` is called with a valid JWT, title, and candidates array, THE Backend SHALL build and submit a `create_election` Contract invocation.
2. WHEN the transaction is confirmed, THE Backend SHALL return the Election_ID and Transaction_Hash.
3. WHEN `POST /voting/elections` is called without a valid JWT, THE Backend SHALL return a 401 Unauthorized response.
4. WHEN `POST /voting/elections` is called with a missing title or empty candidates array, THE Backend SHALL return a 400 Bad Request response before submitting any transaction.

---

### Requirement 10: Vote Casting via API

**User Story:** As a Voter, I want to call a REST endpoint to cast my vote, so that the Backend relays my ballot to the Contract and returns a verifiable receipt.

#### Acceptance Criteria

1. WHEN `POST /voting/cast` is called with a valid JWT, election_id, and candidate_index, THE Backend SHALL build and submit a `cast_vote` Contract invocation using the Voter's Keypair.
2. WHEN the transaction is confirmed, THE Backend SHALL return the Transaction_Hash as the vote receipt.
3. WHEN `POST /voting/cast` is called without a valid JWT, THE Backend SHALL return a 401 Unauthorized response.
4. WHEN the Contract returns a duplicate-vote error, THE Backend SHALL return a 409 Conflict response.
5. WHEN the Contract returns an election-closed error, THE Backend SHALL return a 422 Unprocessable Entity response.

---

### Requirement 11: Stellar Account and Network Queries

**User Story:** As a developer or Voter, I want to query Stellar account balances, transaction details, and network status, so that I can monitor on-chain activity.

#### Acceptance Criteria

1. WHEN `GET /stellar/account/:publicKey` is called, THE Backend SHALL return the account's XLM balance and sequence number from the Stellar network.
2. WHEN `GET /stellar/account/:publicKey` is called with a public key that does not exist on the network, THE Backend SHALL return a 404 Not Found response.
3. WHEN `GET /stellar/transaction/:txHash` is called, THE Backend SHALL return the transaction details from the Stellar network.
4. WHEN `GET /stellar/network-status` is called, THE Backend SHALL return the current network passphrase and latest ledger sequence.
5. WHEN `POST /stellar/fund-testnet` is called with a valid public key, THE Backend SHALL request funding from the Stellar Friendbot service and return the result.

---

### Requirement 12: NestJS Application Infrastructure

**User Story:** As a contributor, I want a well-structured NestJS application with standard infrastructure, so that I can extend the codebase predictably.

#### Acceptance Criteria

1. THE Backend SHALL organize code into four NestJS modules: AuthModule, VotingModule, StellarModule, and UsersModule.
2. THE Backend SHALL apply a global exception filter that maps unhandled errors to structured JSON responses with statusCode, message, and timestamp fields.
3. THE Backend SHALL apply a global validation pipe that rejects requests with invalid DTO payloads and returns 400 responses with field-level error details.
4. THE Backend SHALL load all secrets and configuration values (JWT secret, database URL, Contract ID, RPC URL, encryption key) from environment variables via a ConfigModule.
5. THE Backend SHALL expose a `/health` endpoint that returns a 200 response when the application is running.
6. WHERE the application is running in development mode, THE Backend SHALL enable CORS for all origins.

---

### Requirement 13: Rate Limiting on Vote Casting

**User Story:** As a platform operator, I want the vote-casting endpoint to enforce per-user rate limits, so that spam submissions cannot degrade contract performance or inflate transaction costs.

#### Acceptance Criteria

1. THE Backend SHALL enforce a per-authenticated-user rate limit on `POST /voting/cast`, defaulting to a maximum of 10 requests per 60-second window.
2. WHEN an authenticated user exceeds the configured rate limit within the window, THE Backend SHALL return a 429 Too Many Requests response before building or submitting any transaction.
3. THE Backend SHALL load the rate-limit threshold from an environment variable (e.g. `VOTE_RATE_LIMIT_PER_MINUTE`), falling back to the default of 10 when the variable is not set.
4. WHEN a 429 response is returned, THE Backend SHALL include a `Retry-After` header indicating the number of seconds until the rate-limit window resets.
5. THE rate-limit counter SHALL be scoped to the authenticated user's ID, so that one user's limit does not affect another user's ability to cast votes.
