#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, Map, String, Vec};

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum ContractError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    ElectionNotFound = 4,
    // 5 reserved
    ElectionNotOpen = 6,
    ElectionClosed = 7,
    CandidateOutOfRange = 8,
    DuplicateVote = 9,
    EmptyCandidates = 10,
    TitleTooLong = 11,
    TooManyCandidates = 12,
    AlreadyOpen = 13,
}

#[contracttype]
#[derive(Clone, PartialEq)]
pub enum ElectionState {
    Pending,
    Open,
    Closed,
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

#[contracttype]
pub enum DataKey {
    Admin,
    ElectionCount,
    Election(u32),
    Vote(u32, Address),
    Tally(u32),
}

#[contract]
pub struct VotingContract;

#[contractimpl]
impl VotingContract {
    pub fn initialize(env: Env, admin: Address) -> Result<(), ContractError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(ContractError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::ElectionCount, &0u32);
        Ok(())
    }

    pub fn create_election(
        env: Env,
        creator: Address,
        title: String,
        candidates: Vec<String>,
    ) -> Result<u32, ContractError> {
        creator.require_auth();

        if candidates.is_empty() {
            return Err(ContractError::EmptyCandidates);
        }
        if title.len() > 256 {
            return Err(ContractError::TitleTooLong);
        }
        if candidates.len() > 100 {
            return Err(ContractError::TooManyCandidates);
        }

        let count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::ElectionCount)
            .unwrap_or(0);
        let election_id = count;
        env.storage()
            .instance()
            .set(&DataKey::ElectionCount, &(count + 1));

        let election = Election {
            id: election_id,
            title: title.clone(),
            candidates: candidates.clone(),
            state: ElectionState::Pending,
            creator: creator.clone(),
        };
        env.storage()
            .persistent()
            .set(&DataKey::Election(election_id), &election);

        let mut tally: Map<u32, u32> = Map::new(&env);
        for i in 0..candidates.len() {
            tally.set(i as u32, 0u32);
        }
        env.storage()
            .persistent()
            .set(&DataKey::Tally(election_id), &tally);

        env.events().publish(
            (symbol_short!("election"), symbol_short!("created")),
            (election_id, title),
        );

        Ok(election_id)
    }

    pub fn open_election(
        env: Env,
        caller: Address,
        election_id: u32,
    ) -> Result<(), ContractError> {
        caller.require_auth();

        let mut election: Election = env
            .storage()
            .persistent()
            .get(&DataKey::Election(election_id))
            .ok_or(ContractError::ElectionNotFound)?;

        if caller != election.creator {
            return Err(ContractError::Unauthorized);
        }

        match election.state {
            ElectionState::Open => return Err(ContractError::AlreadyOpen),
            ElectionState::Closed => return Err(ContractError::ElectionClosed),
            ElectionState::Pending => {}
        }

        election.state = ElectionState::Open;
        env.storage()
            .persistent()
            .set(&DataKey::Election(election_id), &election);

        env.events().publish(
            (symbol_short!("election"), symbol_short!("opened")),
            election_id,
        );

        Ok(())
    }

    pub fn close_election(
        env: Env,
        caller: Address,
        election_id: u32,
    ) -> Result<(), ContractError> {
        caller.require_auth();

        let mut election: Election = env
            .storage()
            .persistent()
            .get(&DataKey::Election(election_id))
            .ok_or(ContractError::ElectionNotFound)?;

        if caller != election.creator {
            return Err(ContractError::Unauthorized);
        }

        if election.state != ElectionState::Open {
            return Err(ContractError::ElectionClosed);
        }

        election.state = ElectionState::Closed;
        env.storage()
            .persistent()
            .set(&DataKey::Election(election_id), &election);

        env.events().publish(
            (symbol_short!("election"), symbol_short!("closed")),
            election_id,
        );

        Ok(())
    }

    pub fn cast_vote(
        env: Env,
        voter: Address,
        election_id: u32,
        candidate_index: u32,
    ) -> Result<(), ContractError> {
        voter.require_auth();

        let election: Election = env
            .storage()
            .persistent()
            .get(&DataKey::Election(election_id))
            .ok_or(ContractError::ElectionNotFound)?;

        match election.state {
            ElectionState::Pending => return Err(ContractError::ElectionNotOpen),
            ElectionState::Closed => return Err(ContractError::ElectionClosed),
            ElectionState::Open => {}
        }

        if candidate_index >= election.candidates.len() as u32 {
            return Err(ContractError::CandidateOutOfRange);
        }

        if env
            .storage()
            .persistent()
            .has(&DataKey::Vote(election_id, voter.clone()))
        {
            return Err(ContractError::DuplicateVote);
        }

        env.storage()
            .persistent()
            .set(&DataKey::Vote(election_id, voter.clone()), &candidate_index);

        let mut tally: Map<u32, u32> = env
            .storage()
            .persistent()
            .get(&DataKey::Tally(election_id))
            .unwrap_or_else(|| Map::new(&env));

        let current = tally.get(candidate_index).unwrap_or(0);
        tally.set(candidate_index, current + 1);

        env.storage()
            .persistent()
            .set(&DataKey::Tally(election_id), &tally);

        env.events().publish(
            (symbol_short!("vote"), symbol_short!("voted")),
            (election_id, voter),
        );

        Ok(())
    }

    pub fn get_election(env: Env, election_id: u32) -> Result<Election, ContractError> {
        env.storage()
            .persistent()
            .get(&DataKey::Election(election_id))
            .ok_or(ContractError::ElectionNotFound)
    }

    pub fn get_results(env: Env, election_id: u32) -> Result<Map<u32, u32>, ContractError> {
        env.storage()
            .persistent()
            .get(&DataKey::Tally(election_id))
            .ok_or(ContractError::ElectionNotFound)
    }

    pub fn has_voted(env: Env, election_id: u32, voter: Address) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Vote(election_id, voter))
    }
}
