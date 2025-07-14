// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/**
 * @title ICoindepoSaleDistribution
 * @author PixelPlex.inc
 * @notice Interface for Coindepo sale distribution contract with split vesting logic.
 */
interface ICoindepoSaleDistribution {
    struct CustodyPart {
        address beneficiary; ///< Address receiving claimed tokens for the custody part.
        uint256 amount; ///< Total allocation for the custody part.
        uint256 phaseOneTotalAmount; ///< Total amount for phase one.
        uint256 phaseOneDaily; ///< Amount claimed daily during phase one.
        uint256 phaseTwoWindowAmount; ///< Amount for each window during phase two.
        uint256 withdrawn; ///< Total amount already claimed.
    }

    struct VestingData {
        uint256 amount; ///< Total allocation for the user.
        uint256 phaseOneTotalAmount; ///< Total amount for phase one.
        uint256 phaseOneDaily; ///< Amount claimed daily during phase one.
        uint256 phaseTwoWindowAmount; ///< Amount for each window during phase two.
        uint256 withdrawn; ///< Total amount already claimed.
    }

    /**
     * @notice Emitted when the vesting process is started.
     * @param totalLockAmount Total amount of tokens locked for distribution.
     * @param startedAt Timestamp when vesting starts.
     */
    event VestingStarted(uint256 totalLockAmount, uint256 startedAt);

    /**
     * @notice Emitted when the custody allocation is created.
     * @param custodyPart Struct containing custody allocation details.
     */
    event CustodyPartCreated(CustodyPart custodyPart);

    /**
     * @notice Emitted when user vesting data is created.
     * @param user Address of the user.
     * @param vestingData Struct containing user's vesting allocation details.
     */
    event VestingDataCreated(address indexed user, VestingData vestingData);

    /**
     * @notice Emitted when the custody beneficiary claims tokens.
     * @param amount Amount of tokens claimed.
     */
    event CustodyPartClaimed(uint256 amount);

    /**
     * @notice Emitted when a user claims unlocked tokens.
     * @param user Address of the user claiming tokens.
     * @param amount Amount of tokens claimed.
     */
    event VestingClaimed(address indexed user, uint256 amount);

    /**
     * @notice Indicates that phases configuration was provided with invalid values.
     * @param phaseOneTotalX18 Total amount for phase one in X18 format.
     * @param phaseOneDuration Duration of phase one in seconds.
     * @param phaseTwoTotalWindows Number of vesting windows in phase two.
     * @param phaseTwoWindowX18 Fraction (X18) of the phase two allocation for each window.
     */
    error InvalidPhasesConfiguration(
        uint256 phaseOneTotalX18,
        uint256 phaseOneDuration,
        uint256 phaseTwoTotalWindows,
        uint256 phaseTwoWindowX18
    );

    /**
     * @notice Indicates that a zero address was provided where a valid address is required.
     */
    error InvalidAddress();

    /**
     * @notice Indicates that an invalid (zero) amount was provided where a positive amount is required.
     */
    error InvalidAmount();

    /**
     * @notice Indicates that the batch input lengths for users and amounts do not match.
     * @param usersLength The length of the users array.
     * @param amountLength The length of the amounts array.
     */
    error InvalidBatchInput(uint256 usersLength, uint256 amountLength);

    /**
     * @notice Indicates that the provided start timestamp is invalid.
     */
    error InvalidStartTimestamp();

    /**
     * @notice Indicates that the custody part has already been created and cannot be created again.
     */
    error CustodyPartAlreadyExists();

    /**
     * @notice Indicates that the vesting data for this user already exists.
     * @param user Address of the user for which vesting data already exists.
     * @param vestingData Existing vesting data for the user.
     */
    error VestingDataAlreadyExists(address user, VestingData vestingData);

    /**
     * @notice Indicates that the distribution is not initialized or has no tokens allocated.
     */
    error NoDistribution();

    /**
     * @notice Indicates that the user has no vesting allocation.
     */
    error HasNoVesting();

    /**
     * @notice Indicates that vesting has not started yet.
     */
    error NotStarted();

    /**
     * @notice Indicates that vesting has already started.
     */
    error AlreadyStarted();

    /**
     * @notice Returns whether the vesting process has started.
     * @return status True if vesting is active, false otherwise.
     */
    function started() external view returns (bool status);

    /**
     * @notice Returns the timestamp when the vesting process started.
     * @return timestamp The Unix timestamp of vesting start.
     */
    function startedAt() external view returns (uint256 timestamp);

    /**
     * @notice Returns the total amount of tokens locked for vesting.
     * @return amount The total lock amount in tokens.
     */
    function totalLockAmount() external view returns (uint256 amount);

    /**
     * @notice Returns the total amount of tokens allocated for phase one in X18 format.
     * @return phaseOneShareX18 The total amount of tokens allocated for phase one in X18 format.
     */
    function phaseOneTotalX18() external view returns (uint256 phaseOneShareX18);

    /**
     * @notice Returns the duration of the first phase (in seconds).
     * @return duration The duration of phase one.
     */
    function phaseOneDuration() external view returns (uint256 duration);

    /**
     * @notice Returns the total duration of phase two in seconds.
     * @dev Duration is calculated as phaseTwoTotalWindows × ONE_MONTH (30 days).
     * @return duration Total seconds in phase two.
     */
    function phaseTwoDuration() external view returns (uint256 duration);

    /**
     * @notice Returns the total number of vesting windows in phase two.
     * @return countOfWindows Number of phase two windows.
     */
    function phaseTwoTotalWindows() external view returns (uint256 countOfWindows);

    /**
     * @notice Returns the X18 fraction representing the share of each window in phase two.
     * @dev The sum over all windows must be 1e18.
     * @return windowShareX18 Fraction of phase two allocation for each window (X18).
     */
    function phaseTwoWindowX18() external view returns (uint256 windowShareX18);

    /**
     * @notice Returns the custody part information.
     * @return custodyPart The current custody part data structure.
     */
    function getCustodyPart() external view returns (CustodyPart memory custodyPart);

    /**
     * @notice Returns the vesting data for a specific user.
     * @param user The address of the user.
     * @return vestingData The vesting data structure for the user.
     */
    function getVestingDataByUser(address user) external view returns (VestingData memory vestingData);

    /**
     * @notice Returns the amount available for claim by the custody beneficiary.
     * @return amount The amount currently available to claim.
     */
    function getAvailableCustodyPartClaimAmount() external view returns (uint256 amount);

    /**
     * @notice Returns the amount available for claim by a specific user.
     * @param user The address of the user.
     * @return amount The amount currently available to claim for the user.
     */
    function getAvailableUserClaimAmount(address user) external view returns (uint256 amount);

    /**
     * @notice Starts the vesting process and locks the tokens in the contract.
     * @dev
     *  - Transfers all required tokens from the admin to the contract.
     *
     * Requirements:
     *  - Can only be called by an account with `ADMIN_ROLE`.
     *  - Can only be called before the vesting process has started.
     *  - The total lock amount must be non-zero.
     *  - The specified `startTimestamp` must not be less than the current block timestamp.
     *
     * - Emits a {VestingStarted} event.
     *
     * @param startTimestamp The Unix timestamp at which the vesting should start.
     * @return startedAt_ The actual timestamp when vesting was started.
     */
    function start(uint256 startTimestamp) external returns (uint256 startedAt_);

    /**
     * @notice Registers the custody part (off-chain distribution) for a specific beneficiary.
     * @dev
     *  - Updates the internal custody state.
     *
     * Requirements:
     *  - Can only be called by an account with `ADMIN_ROLE`.
     *  - Can only be called before the vesting process has started.
     *  - `beneficiary` must not be the zero address.
     *  - `amount` must be greater than zero.
     *  - The custody part must not already exist.
     *
     *  - Emits a {CustodyPartCreated} event.
     *
     * @param beneficiary The address to receive the custody part tokens.
     * @param amount The total amount of tokens to allocate.
     * @return True if successfully created.
     */
    function createCustodyPart(address beneficiary, uint256 amount) external returns (bool);

    /**
     * @notice Registers vesting allocation for a user.
     * @dev
     *  - Updates the internal vesting state for the user.
     *
     * Requirements:
     *  - Can only be called by an account with `ADMIN_ROLE`.
     *  - Can only be called before the vesting process has started.
     *  - `user` must not be the zero address.
     *  - `amount` must be greater than zero.
     *  - The vesting data for the user must not already exist.
     *
     *  - Emits a {VestingDataCreated} event.
     *
     * @param user The address of the user.
     * @param amount The total amount of tokens to allocate to the user.
     * @return True if successfully created.
     */
    function createVestingData(address user, uint256 amount) external returns (bool);

    /**
     * @notice Registers vesting allocations for multiple users in a single transaction.
     * @dev
     *  - Updates the internal vesting state for all users.
     *
     * Requirements:
     *  - Can only be called by an account with `ADMIN_ROLE`.
     *  - Can only be called before the vesting process has started.
     *  - `users` and `amounts` arrays must be the same length and not empty.
     *  - Each user address must not be zero.
     *  - Each amount must be greater than zero.
     *  - No user must already have vesting data.
     *
     *  - Emits a {VestingDataCreated} event for each user.
     *
     * @param users Array of user addresses.
     * @param amounts Array of token amounts to allocate to each user.
     * @return True if all allocations were successfully created.
     */
    function batchCreateVestingData(address[] calldata users, uint256[] calldata amounts) external returns (bool);

    /**
     * @notice Claims available tokens for the custody beneficiary, according to the vesting schedule.
     * @dev
     *  - Transfers tokens to the custody beneficiary if available.
     *
     * Requirements:
     *  - Can only be called by an account with `ADMIN_ROLE`.
     *  - Can only be called after the vesting process has started.
     *  - There must be tokens available to claim.
     *
     *  - Emits a {CustodyPartClaimed} event.
     *
     * @return claimAmount The amount of tokens claimed.
     */
    function claimCustodyPart() external returns (uint256 claimAmount);

    /**
     * @notice Claims available tokens for the caller (user) according to the vesting schedule.
     * @dev
     *  - Transfers tokens to the caller if available.
     *
     * Requirements:
     *  - Can only be called after the vesting process has started.
     *  - The caller must have vesting data.
     *  - There must be tokens available to claim.
     *
     *  - Emits a {VestingClaimed} event.
     *
     * @return claimAmount The amount of tokens claimed.
     */
    function claimVesting() external returns (uint256 claimAmount);
}
