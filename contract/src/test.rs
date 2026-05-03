#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, vec, Address, Env, String};

fn setup() -> (Env, Address, VotingContractClient<'static>) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, VotingContract);
    let client = VotingContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);
    (env, admin, client)
}

#[test]
fn test_initialize() {
    let (_, _, client) = setup();
    // second init must fail
    let admin2 = Address::generate(&client.env);
    let result = client.try_initialize(&admin2);
    assert!(result.is_err());
}

#[test]
fn test_create_and_get_election() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Best Language"),
        &vec![
            &env,
            String::from_str(&env, "Rust"),
            String::from_str(&env, "Go"),
        ],
    );
    assert_eq!(id, 0u32);
    let election = client.get_election(&id);
    assert_eq!(election.state, ElectionState::Pending);
    assert_eq!(election.candidates.len(), 2);
}

#[test]
fn test_open_and_close_election() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Test"),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    client.open_election(&creator, &id);
    assert_eq!(client.get_election(&id).state, ElectionState::Open);
    client.close_election(&creator, &id);
    assert_eq!(client.get_election(&id).state, ElectionState::Closed);
}

#[test]
fn test_cast_vote_and_get_results() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let voter = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Vote Test"),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    client.open_election(&creator, &id);
    client.cast_vote(&voter, &id, &0u32);
    let results = client.get_results(&id);
    assert_eq!(results.get(0u32).unwrap(), 1u32);
    assert_eq!(results.get(1u32).unwrap(), 0u32);
}

#[test]
fn test_duplicate_vote_fails() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let voter = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Dup Test"),
        &vec![&env, String::from_str(&env, "A")],
    );
    client.open_election(&creator, &id);
    client.cast_vote(&voter, &id, &0u32);
    let result = client.try_cast_vote(&voter, &id, &0u32);
    assert!(result.is_err());
}

#[test]
fn test_vote_on_closed_election_fails() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let voter = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Closed Test"),
        &vec![&env, String::from_str(&env, "A")],
    );
    client.open_election(&creator, &id);
    client.close_election(&creator, &id);
    let result = client.try_cast_vote(&voter, &id, &0u32);
    assert!(result.is_err());
}

#[test]
fn test_has_voted() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let voter = Address::generate(&env);
    let id = client.create_election(
        &creator,
        &String::from_str(&env, "Has Voted"),
        &vec![&env, String::from_str(&env, "A")],
    );
    client.open_election(&creator, &id);
    assert!(!client.has_voted(&id, &voter));
    client.cast_vote(&voter, &id, &0u32);
    assert!(client.has_voted(&id, &voter));
}

#[test]
fn test_empty_candidates_fails() {
    let (env, _, client) = setup();
    let creator = Address::generate(&env);
    let result = client.try_create_election(
        &creator,
        &String::from_str(&env, "Empty"),
        &vec![&env],
    );
    assert!(result.is_err());
}
