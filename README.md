# CoinDepo smart-contracts

This repo will have a code of CoinDepo Smart Contracts.

## Deployment config

```
{
  "INFURA_KEY": "",
  "DEPLOYER_KEY": "",
  "OPERATOR_KEY": "",
  "GAS_PRICE": "auto",
  "LOGGING": true,
  "DEPLOY": {
    "COINDEPO_TOKEN": {
      "NAME": "CoinDepo Token",
      "SYMBOL": "COINDEPO",
      "LZ_ENDPOINT": null,
      "OWNER": null,
      "PREMINT_AMOUNT": "1000000000000000000000000000"
    },
    "COINDEPO_POOLS_VESTING": {
      "ADMIN": null,
      "COINDEPO_TOKEN": null,
      "POOLS": [
        {
          "POOL_NAME": "Liquidity",
          "BENEFICIARY": "",
          "AMOUNT": "",
          "INITIAL_UNLOCK_X18": "",
          "INITIAL_UNLOCK_DELAY": "",
          "VESTING": ""
        },
        {
          "POOL_NAME": "Team",
          "BENEFICIARY": "",
          "AMOUNT": "",
          "INITIAL_UNLOCK_X18": "",
          "INITIAL_UNLOCK_DELAY": "",
          "VESTING": ""
        },
        {
          "POOL_NAME": "Marketing",
          "BENEFICIARY": "",
          "AMOUNT": "",
          "INITIAL_UNLOCK_X18": "",
          "INITIAL_UNLOCK_DELAY": "",
          "VESTING": ""
        },
        {
          "POOL_NAME": "Charity",
          "BENEFICIARY": "",
          "AMOUNT": "",
          "INITIAL_UNLOCK_X18": "",
          "INITIAL_UNLOCK_DELAY": "",
          "VESTING": ""
        }
      ],
      "START_TIMESTAMP": ""
    },
    "COINDEPO_SALE_DISTRIBUTION": {
      "ADMIN": null,
      "COINDEPO_TOKEN": null,
      "PHASE_ONE_TOTAL_X18": "",
      "PHASE_ONE_DURATION": "",
      "PHASE_TWO_TOTAL_WINDOWS": "",
      "PHASE_TWO_WINDOW_X18": "",
      "CUSTODY_PART": {
        "BENEFICIARY": "",
        "AMOUNT": ""
      },
      "VESTING_DATA_BATCH_SIZE": "",
      "VESTING_DATA": [],
      "START_TIMESTAMP": ""
    },
    "COINDEPO_RESERVES": {
      "ADMIN": null,
      "COINDEPO_TOKEN": null,
      "PHASE_ONE_TOTAL_X18": "",
      "PHASE_ONE_DURATION": "",
      "PHASE_TWO_TOTAL_WINDOWS": "",
      "PHASE_TWO_WINDOW_X18": "",
      "CUSTODY_PART_EARNED_BONUSES": {
        "BENEFICIARY": "",
        "AMOUNT": ""
      },
      "CUSTODY_PART_RESERVES": {
        "BENEFICIARY": "",
        "AMOUNT": ""
      },
      "EARN_BONUS_VESTING_DATA_BATCH_SIZE": "",
      "EARN_BONUS_VESTING_DATA": [],
      "START_TIMESTAMP": ""
    }
  }
  "SCRIPTS": {},
  "EXPLORER_API_KEY": {
    "ETHERSCAN": ""
  },
  "FORK": {
    "ENABLED": false,
    "PROVIDER_URI": ""
  },
  "GAS_REPORTER": {
    "ENABLED": false,
    "COINMARKETCAP_API_KEY": "",
    "CURRENCY": "USD",
    "TOKEN": "ETH",
    "GAS_PRICE_API": "https://api.etherscan.io/api?module=proxy&action=eth_gasPrice"
  },
  "DOCGEN": {
    "OUT_DIR": "./docs",
    "CLEAR": true,
    "RUN_ON_COMPILE": false
  }
}
```

## Setting project

### Install dependencies

```sh
yarn install
```

---

### Compile contracts

```sh
yarn compile
```

---

### Migrate contracts

```sh
yarn migrate:<NETWORK> (mainnet, sepolia)
```

---

### Verify contracts

To verify the contract, you must specify the names of the contracts for verification through "," WITHOUT SPACES

```sh
yarn verify:<NETWORK> <NAME_CONTRACT_FIRST>,<NAME_CONTRACT_SECOND>
```

---

### Tests contracts

Tests must be run on a fork of the network for token related tests to pass, as they use LayerZero dependency.

```sh
# Run Tests
yarn test

# Run test with fulltrace
yarn test -vvvv

# Run test watcher
yarn test:watch
```

---

### Node hardhat(Localfork)

NOTE:// To work with a node or fork, you need to run the node in a separate console

```sh
# Run Node hardhat (For run localfork setting config { FORK_ENABLED: true, FORK_PROVIDER_URI: "https://...."})
yarn node

# Run test watcher
yarn test:node
```

---

### Coverage

```sh
yarn coverage
```

---

### Gas reporter

You can start the gas reporter either through a separate gas reporter script through "**yarn**" or by changing the variable in the config "**GAS_REPORTER.ENABLED**" when running tests

```sh
# Native gas reporter
yarn gas-reporter

# GAS_REPORTER.ENABLED = true
yarn test
```

---

### Generation of documentation

You can start the docgen either through a separate docgen script through "**yarn**" or by changing the variable in the config "**DOCGEN.RUN_ON_COMPILE**» when running compiling

```sh
# Native docgen
yarn docgen

# DOCGEN.RUN_ON_COMPILE = true
yarn compile
```

---

### Clean

```sh
# Rm artifacts, cache, typechain-types
yarn clean

# Rm deployments for choose network
yarn clean:deployments <NETWORK>
```

### Linter

```sh
# Checking code style for .ts, .sol
yarn lint

# Run fix code style for .ts, .sol
yarn lint:fix

# Checking code style for .ts
yarn lint:ts

# Run fix code style for .ts
yarn lint:ts:fix

# Checking code style for .sol
yarn lint:sol

# Run fix code style for .sol
yarn lint:sol:fix
```

## Auto audit with slither

To run the analyzer, you must first install it globally

To audit all contracts, use the command :

```sh
slither .
```

To exclude warnings in subsequent audits, use :

```sh
slither . --triage
```
