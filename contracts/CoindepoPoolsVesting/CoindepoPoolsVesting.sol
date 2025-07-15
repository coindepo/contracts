// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICoindepoPoolsVesting} from "./ICoindepoPoolsVesting.sol";

/**
 * @title CoindepoPoolsVesting
 * @author PixelPlex.inc
 * @notice Vesting contract for multiple tokenomics pools with flexible parameters and individual beneficiaries.
 * @dev Pools can only be created before vesting is started (TGE). Unlocking can only be performed after start.
 *      All actions are restricted to ADMIN_ROLE.
 */
contract CoindepoPoolsVesting is ICoindepoPoolsVesting, AccessControl {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    uint256 public constant MONTH = 30 days;

    IERC20 public immutable coinDepoToken;

    bool private _started;
    uint256 private _startedAt;
    uint256 private _totalLockAmount;

    mapping(bytes32 name => Pool) private _pools;

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function started() external view returns (bool status) {
        return _started;
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function startedAt() external view returns (uint256 timestamp) {
        return _startedAt;
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function totalLockAmount() external view returns (uint256 amount) {
        return _totalLockAmount;
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function getPool(bytes32 name) external view returns (Pool memory pool) {
        return _pools[name];
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function getAvailableUnlockAmount(bytes32 name) public view returns (uint256 amount) {
        Pool storage pool = _pools[name];
        require(pool.amount != 0, InvalidPoolName());
        amount = _availableToUnlock(pool);
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function getAvailableUnlockAmounts(bytes32[] calldata names) external view returns (uint256[] memory amounts) {
        uint256 length = names.length;
        amounts = new uint256[](length);
        for (uint256 i = 0; i < length; i++) {
            amounts[i] = getAvailableUnlockAmount(names[i]);
        }
    }

    /**
     * @notice Initializes the contract with the specified parameters.
     * @dev Grants admin roles and sets immutable CoinDepo token address.
     *
     * Requirements:
     *  - `admin_` must not be the zero address.
     *  - `coinDepoToken_` must not be the zero address.
     *
     * @param admin_ Address to be granted admin and default admin roles.
     * @param coinDepoToken_ ERC20 token address for vesting.
     */
    constructor(address admin_, address coinDepoToken_) onlyValidAddress(admin_) onlyValidAddress(coinDepoToken_) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(ADMIN_ROLE, admin_);
        coinDepoToken = IERC20(coinDepoToken_);
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function start(uint256 startTimestamp) external onlyRole(ADMIN_ROLE) onlyNotStarted returns (uint256 startedAt_) {
        uint256 totalLockAmount_ = _totalLockAmount;
        require(totalLockAmount_ != 0, NoPools());
        require(startTimestamp >= block.timestamp, InvalidStartTimestamp());
        _started = true;
        _startedAt = startedAt_ = startTimestamp;
        coinDepoToken.transferFrom(msg.sender, address(this), totalLockAmount_);
        emit VestingStarted(totalLockAmount_, startedAt_);
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function createPool(PoolParams calldata params) external onlyRole(ADMIN_ROLE) onlyNotStarted returns (bool) {
        _createPool(params);
        return true;
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function batchCreatePool(PoolParams[] calldata params) external onlyRole(ADMIN_ROLE) onlyNotStarted returns (bool) {
        uint256 length = params.length;
        for (uint256 i = 0; i < length; i++) {
            _createPool(params[i]);
        }
        return true;
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function unlockTokens(bytes32 poolName) external onlyRole(ADMIN_ROLE) onlyStarted returns (uint256 unlockAmount) {
        unlockAmount = _unlockTokens(poolName);
    }

    /**
     * @inheritdoc ICoindepoPoolsVesting
     */
    function batchUnlockTokens(
        bytes32[] calldata poolNames
    ) external onlyRole(ADMIN_ROLE) onlyStarted returns (uint256 totalUnlockAmount) {
        uint256 length = poolNames.length;
        for (uint256 i = 0; i < length; i++) {
            totalUnlockAmount += _unlockTokens(poolNames[i]);
        }
    }

    /**
     * @notice Creates a new vesting pool in storage.
     * @dev Calculates and stores initial unlock and monthly unlock values. Emits {PoolCreated}.
     * @param params Pool parameters.
     */
    function _createPool(PoolParams calldata params) private {
        require(params.poolName != bytes32(0), InvalidPoolName());
        require(params.beneficiary != address(0), InvalidAddress());
        require(params.amount != 0, InvalidPoolAmount());
        require(params.initialUnlockX18 != 0 && params.initialUnlockX18 <= 1e18, InvalidPoolInitialUnlockX18());
        require(params.vesting != 0, InvalidVesting());
        Pool storage pool = _pools[params.poolName];
        require(pool.amount == 0, PoolAlreadyExists());
        pool.beneficiary = params.beneficiary;
        pool.amount = params.amount;
        pool.initialUnlockAmount = (params.amount * params.initialUnlockX18) / 1e18;
        pool.initialUnlockDelay = params.initialUnlockDelay;
        pool.vesting = params.vesting * MONTH;
        pool.monthlyUnlock = ((params.amount - pool.initialUnlockAmount) * MONTH) / pool.vesting;
        _totalLockAmount += params.amount;
        emit PoolCreated(params.poolName, pool);
    }

    /**
     * @notice Unlocks and transfers tokens for a specific pool.
     * @dev Transfers unlocked tokens to the beneficiary and updates withdrawn amount. Emits {Unlocked}.
     * @param poolName Name of the pool.
     * @return unlockAmount Amount of tokens transferred.
     */
    function _unlockTokens(bytes32 poolName) private returns (uint256 unlockAmount) {
        Pool storage pool = _pools[poolName];
        require(pool.amount != 0, InvalidPoolName());
        unlockAmount = _availableToUnlock(pool);
        if (unlockAmount != 0) {
            pool.withdrawn = pool.withdrawn + unlockAmount;
            coinDepoToken.transfer(pool.beneficiary, unlockAmount);
            emit Unlocked(poolName, unlockAmount);
        }
    }

    /**
     * @notice Calculates the amount of tokens available for unlocking for a pool.
     * @param pool Reference to pool struct.
     * @return unlockAmount Amount currently available for unlock.
     */
    function _availableToUnlock(Pool storage pool) private view returns (uint256 unlockAmount) {
        uint256 timestamp = block.timestamp;
        uint256 startTimestamp = _startedAt + pool.initialUnlockDelay;
        uint256 endTimestamp = startTimestamp + pool.vesting;
        if (timestamp < startTimestamp) return 0;
        else if (timestamp >= endTimestamp) return pool.amount - pool.withdrawn;
        else {
            uint256 closeMonths = (timestamp - startTimestamp) / MONTH;
            uint256 vestingClaimAmount = closeMonths * pool.monthlyUnlock;
            uint256 withdrawAmount = pool.initialUnlockAmount + vestingClaimAmount;
            unlockAmount = withdrawAmount <= pool.withdrawn ? 0 : withdrawAmount - pool.withdrawn;
        }
    }

    /**
     * @notice Modifier that checks that the passed address is not zero address.
     * @dev Checks the `address_` is not zero address.
     * @param address_ Address to check.
     */
    modifier onlyValidAddress(address address_) {
        require(address_ != address(0), InvalidAddress());
        _;
    }

    /**
     * @notice Modifier that allows functions to execute only if the lockup has started.
     * @dev Checks the `_started` flag to ensure the lockup process is active.
     */
    modifier onlyStarted() {
        require(_started, NotStarted());
        _;
    }

    /**
     * @notice Modifier that allows functions to execute only if the lockup has not started.
     * @dev Checks the `_started` flag to ensure the lockup process is inactive.
     */
    modifier onlyNotStarted() {
        require(!_started, AlreadyStarted());
        _;
    }
}
