// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/**
 * @title ICoindepoPoolsVesting
 * @author PixelPlex.inc
 * @notice Interface for Coindepo tokenomics pools vesting contract.
 */
interface ICoindepoPoolsVesting {
    struct PoolParams {
        bytes32 poolName; ///< Unique name of the pool.
        address beneficiary; ///< Address receiving unlocked tokens.
        uint256 amount; ///< Total amount allocated to the pool.
        uint256 initialUnlockX18; ///< Initial unlock percentage (scaled by 1e18).
        uint256 initialUnlockDelay; ///< Delay (in seconds) before initial unlock.
        uint256 vesting; ///< Total vesting duration (in months).
    }

    struct Pool {
        address beneficiary; ///< Address receiving unlocked tokens.
        uint256 amount; ///< Total amount allocated to the pool.
        uint256 initialUnlockAmount; ///< Absolute value of initial unlock.
        uint256 initialUnlockDelay; ///< Delay (in seconds) before initial unlock.
        uint256 vesting; ///< Total vesting duration (in seconds).
        uint256 monthlyUnlock; ///< Amount unlocked every month (after initial unlock).
        uint256 withdrawn; ///< Total amount already withdrawn.
    }

    /**
     * @notice Emitted when vesting is started.
     * @param totalLockAmount Total amount of tokens locked for vesting.
     * @param startedAt Timestamp when vesting started.
     */
    event VestingStarted(uint256 totalLockAmount, uint256 startedAt);

    /**
     * @notice Emitted when a new pool is created.
     * @param poolName Unique name of the pool.
     * @param pool Pool struct with configuration parameters.
     */
    event PoolCreated(bytes32 indexed poolName, Pool pool);

    /**
     * @notice Emitted when tokens are unlocked for a pool.
     * @param poolName Name of the pool.
     * @param amount Amount of tokens unlocked.
     */
    event Unlocked(bytes32 indexed poolName, uint256 amount);

    /**
     * @notice Indicates that a zero address was provided where a valid address is required.
     */
    error InvalidAddress();

    /**
     * @notice Indicates that the provided pool name is invalid or zero.
     */
    error InvalidPoolName();

    /**
     * @notice Indicates that the provided pool amount is invalid or zero.
     */
    error InvalidPoolAmount();

    /**
     * @notice Indicates that the provided initial unlock value is invalid or zero.
     */
    error InvalidPoolInitialUnlockX18();

    /**
     * @notice Indicates that the provided vesting count is zero.
     */
    error InvalidVesting();

    /**
     * @notice Indicates that a pool with the specified name already exists.
     */
    error PoolAlreadyExists();

    /**
     * @notice Indicates that no vesting pools have been created yet.
     */
    error NoPools();

    /**
     * @notice Indicates that the provided start timestamp is invalid (lt now).
     */
    error InvalidStartTimestamp();

    /**
     * @notice Indicates that vesting has not started yet.
     */
    error NotStarted();

    /**
     * @notice Indicates that vesting has already started.
     */
    error AlreadyStarted();

    /**
     * @notice Returns true if vesting has started.
     * @return status True if vesting started, false otherwise.
     */
    function started() external view returns (bool status);

    /**
     * @notice Returns the timestamp when vesting started.
     * @return timestamp Timestamp of vesting start, or 0 if not started.
     */
    function startedAt() external view returns (uint256 timestamp);

    /**
     * @notice Returns the total amount of tokens locked for all pools.
     * @return amount Total locked amount.
     */
    function totalLockAmount() external view returns (uint256 amount);

    /**
     * @notice Returns pool configuration and state by pool name.
     * @param name Pool name.
     * @return pool Pool struct.
     */
    function getPool(bytes32 name) external view returns (Pool memory pool);

    /**
     * @notice Returns the currently available amount for unlocking for a given pool.
     * @param name Pool name.
     * @return amount Amount available for unlock.
     */
    function getAvailableUnlockAmount(bytes32 name) external view returns (uint256 amount);

    /**
     * @notice Returns available amounts for unlocking for multiple pools.
     * @param names Array of pool names.
     * @return amounts Array of amounts available for unlock.
     */
    function getAvailableUnlockAmounts(bytes32[] calldata names) external view returns (uint256[] memory amounts);

    /**
     * @notice Starts the vesting schedule and locks all tokens for all created pools.
     * @dev
     *  - Transfers the total required amount of tokens from the caller to the contract.
     *  - Sets the vesting start timestamp for all pools.
     *  - Emits a {VestingStarted} event.
     *
     * Requirements:
     *  - Must be called only once, before vesting is started.
     *  - There must be at least one pool created.
     *  - The caller must approve the contract to spend at least the total required token amount.
     *  - All required tokens must be successfully transferred from the caller to the contract.
     *
     * @param startTimestamp The timestamp when vesting starts.
     * @return startedAt_ The timestamp when vesting started.
     */
    function start(uint256 startTimestamp) external returns (uint256 startedAt_);

    /**
     * @notice Creates a new vesting pool with the given parameters.
     * @dev
     *  - Registers a new pool in storage using provided parameters.
     *  - Calculates initial and monthly unlock values based on input.
     *  - Increases the global total lock amount by the pool's amount.
     *  - Emits a {PoolCreated} event.
     *
     * Requirements:
     *  - Must be called before vesting is started.
     *  - Pool name must not be zero.
     *  - Beneficiary address must not be zero.
     *  - Amount must not be zero.
     *  - Initial unlock value (initialUnlockX18) must not be zero.
     *  - A pool with the same name must not already exist.
     *
     * @param params The pool parameters (name, beneficiary, amount, initial unlock %, delay, vesting duration).
     * @return success True if the pool was successfully created.
     */
    function createPool(PoolParams calldata params) external returns (bool success);

    /**
     * @notice Creates multiple vesting pools in a single transaction.
     * @dev
     *  - Registers each pool using the provided parameters.
     *  - Each pool is created according to the same requirements as {createPool}.
     *  - Increases the total lock amount by the sum of amounts for all pools.
     *  - Emits a {PoolCreated} event for each created pool.
     *
     * Requirements:
     *  - Must be called before vesting is started.
     *  - Each pool in the input array must satisfy all requirements of {createPool}.
     *
     * @param params Array of pool parameters (name, beneficiary, amount, initial unlock %, delay, vesting).
     * @return success True if all pools were successfully created.
     */
    function batchCreatePool(PoolParams[] calldata params) external returns (bool success);

    /**
     * @notice Unlocks and transfers available tokens for a specific pool to its beneficiary.
     * @dev
     *  - Calculates the currently available amount to unlock for the given pool.
     *  - Transfers unlocked tokens to the beneficiary address of the pool.
     *  - Updates the withdrawn amount in the pool.
     *  - Emits an {Unlocked} event on successful unlock.
     *
     * Requirements:
     *  - Vesting must have started.
     *  - Pool with the given name must exist.
     *  - Pool must have available tokens to unlock.
     *
     * @param poolName The name of the pool for which to unlock tokens.
     * @return unlockAmount The amount of tokens unlocked and transferred.
     */
    function unlockTokens(bytes32 poolName) external returns (uint256 unlockAmount);

    /**
     * @notice Unlocks and transfers available tokens for multiple pools in a batch operation.
     * @dev
     *  - For each pool in the input array, calculates the available amount to unlock and transfers tokens to its
     *    beneficiary.
     *  - Updates the withdrawn amount for each pool.
     *  - Emits an {Unlocked} event for each successful unlock.
     *
     * Requirements:
     *  - Vesting must have started.
     *  - Each pool in the input array must exist.
     *  - Each pool must have available tokens to unlock.
     *
     * @param poolNames Array of pool names for which to unlock tokens.
     * @return totalUnlockAmount The sum of all tokens unlocked and transferred in this batch.
     */
    function batchUnlockTokens(bytes32[] calldata poolNames) external returns (uint256 totalUnlockAmount);
}
