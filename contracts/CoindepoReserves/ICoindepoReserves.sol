// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/**
 * @title ICoindepoReserves
 * @author PixelPlex.inc
 * @notice Interface for the CoindepoReserves contract with split vesting logic.
 */
interface ICoindepoReserves {
    struct CustodyPart {
        address beneficiary; ///< Address receiving claimed tokens for the custody part.
        uint256 amount; ///< Total allocation for the custody part.
        uint256 phaseOneTotalAmount; ///< Total amount for phase one.
        uint256 phaseOneDaily; ///< Amount claimed daily during phase one.
        uint256 phaseTwoWindowAmount; ///< Amount for each window during phase two.
        uint256 withdrawn; ///< Total amount already claimed.
    }

    struct EarnedBonusVestingData {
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
     * @notice Emitted when the custody part for earned bonuses is created.
     * @param custodyPart Struct containing details about the custody allocation.
     */
    event CustodyPartEarnedBonusesCreated(CustodyPart custodyPart);

    /**
     * @notice Emitted when the custody part for reserves is created.
     * @param custodyPart Struct containing details about the reserve allocation.
     */
    event CustodyPartReservesCreated(CustodyPart custodyPart);

    /**
     * @notice Emitted when vesting data for earned bonuses is created for a user.
     * @param user Address of the user.
     * @param vestingBonusesData Struct containing user's vesting allocation details.
     */
    event EarnedBonusVestingDataCreated(address indexed user, EarnedBonusVestingData vestingBonusesData);

    /**
     * @notice Emitted when tokens are claimed from the earned bonuses custody part.
     * @param amount Amount of tokens claimed.
     */
    event CustodyPartEarnedBonusesClaimed(uint256 amount);

    /**
     * @notice Emitted when tokens are claimed from the reserves custody part.
     * @param amount Amount of tokens claimed.
     */
    event CustodyPartReservesClaimed(uint256 amount);

    /**
     * @notice Emitted when a user claims tokens from their earned bonus vesting allocation.
     * @param user Address of the user claiming tokens.
     * @param amount Amount of tokens claimed.
     */
    event EarnedBonusVestingDataClaimed(address indexed user, uint256 amount);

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
     * @notice Indicates that custody part already exists and cannot be created again.
     * @param custodyPart Struct containing the existing custody part details.
     */
    error CustodyPartAlreadyExists(CustodyPart custodyPart);

    /**
     * @notice Indicates that vesting data for a user already exists and cannot be created again.
     * @param user Address of the user for whom vesting data already exists.
     * @param vestingData Existing vesting data for the user.
     */
    error EarnedBonusVestingDataAlreadyExists(address user, EarnedBonusVestingData vestingData);

    /**
     * @notice Indicates that there are no reserves to distribute or totalLockAmount is zero.
     */
    error NoReserves();

    /**
     * @notice Indicates that the user has no vesting allocation.
     */
    error HasNoVesting();

    /**
     * @notice Indicates that the caller has no vesting or custody data available.
     */
    error HasNoData();

    /**
     * @notice Indicates that a zero address was provided where a valid address is required.
     */
    error InvalidAddress();

    /**
     * @notice Indicates that an invalid (zero) amount was provided where a positive amount is required.
     */
    error InvalidAmount();

    /**
     * @notice Indicates that the lengths of the batch input arrays do not match.
     * @param usersLength Length of the users array.
     * @param amountLength Length of the amounts array.
     */
    error InvalidBatchInput(uint256 usersLength, uint256 amountLength);

    /**
     * @notice Indicates that the provided start timestamp is invalid.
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
     * @notice Returns the custody part details for earned bonuses.
     * @return Struct with data about the earned bonuses custody part.
     */
    function getCustodyPartEarnedBonuses() external view returns (CustodyPart memory);

    /**
     * @notice Returns the custody part details for the reserves.
     * @return Struct with data about the reserves custody part.
     */
    function getCustodyPartReserves() external view returns (CustodyPart memory);

    /**
     * @notice Returns the vesting data for earned bonuses for a specific user.
     * @param user Address of the user to query.
     * @return Struct with the user's earned bonus vesting data.
     */
    function getEarnBonusVestingDataByUser(address user) external view returns (EarnedBonusVestingData memory);

    /**
     * @notice Returns the currently available claimable amount for the custody part of earned bonuses.
     * @dev Calculates the amount that can be claimed by the beneficiary of the earned bonuses custody part,
     *      based on the vesting schedule and amount already withdrawn.
     * @return amount The currently available claimable amount for the earned bonuses custody part.
     */
    function getAvailableCustodyPartEarnedBonusesClaimAmount() external view returns (uint256 amount);

    /**
     * @notice Returns the currently available claimable amount for the custody part of reserves.
     * @dev Calculates the amount that can be claimed by the beneficiary of the reserves custody part,
     *      based on the vesting schedule and amount already withdrawn.
     * @return amount The currently available claimable amount for the reserves custody part.
     */
    function getAvailableCustodyPartReservesClaimAmount() external view returns (uint256 amount);

    /**
     * @notice Returns the currently available claimable amount for a user's earned bonus vesting data.
     * @dev Calculates the amount that a user can claim from their earned bonus vesting,
     *      based on the vesting schedule and amount already withdrawn.
     *      Reverts if the user does not have any vesting data.
     * @param user The address of the user whose vesting claimable amount is being calculated.
     * @return amount The currently available claimable amount for the user's earned bonus vesting.
     */
    function getAvailableUserEarnedBonusClaimAmount(address user) external view returns (uint256 amount);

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
     * @notice Creates the custody part for fixed (earned) bonuses.
     * @dev
     *  - Allocates a new custody part for the specified beneficiary and amount.
     *  - Configures vesting logic for this custody part.
     *  - Emits a {CustodyPartEarnedBonusesCreated} event.
     *
     * Requirements:
     *  - Can only be called before vesting is started.
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - The beneficiary address must not be zero.
     *  - The amount must be greater than zero.
     *  - The custody part must not already exist.
     *
     * @param beneficiary Address to receive tokens from this custody part.
     * @param amount Total amount allocated for this custody part.
     * @return True if the custody part was successfully created.
     */
    function createCustodyPartEarnedBonuses(address beneficiary, uint256 amount) external returns (bool);

    /**
     * @notice Creates the custody part for community reserves.
     * @dev
     *  - Allocates a new custody part for the specified beneficiary and amount.
     *  - Configures vesting logic for this custody part.
     *  - Emits a {CustodyPartReservesCreated} event.
     *
     * Requirements:
     *  - Can only be called before vesting is started.
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - The beneficiary address must not be zero.
     *  - The amount must be greater than zero.
     *  - The custody part must not already exist.
     *
     * @param beneficiary Address to receive tokens from this custody part.
     * @param amount Total amount allocated for this custody part.
     * @return True if the custody part was successfully created.
     */
    function createCustodyPartReserves(address beneficiary, uint256 amount) external returns (bool);

    /**
     * @notice Creates earned bonus vesting data for a user.
     * @dev
     *  - Allocates and configures vesting data for the specified user and amount.
     *  - Emits an {EarnedBonusVestingDataCreated} event.
     *
     * Requirements:
     *  - Can only be called before vesting is started.
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - The user address must not be zero.
     *  - The amount must be greater than zero.
     *  - Vesting data for this user must not already exist.
     *
     * @param user Address of the user for whom vesting data is being created.
     * @param amount Total amount of earned bonuses allocated for this user.
     * @return True if vesting data was successfully created.
     */
    function createEarnBonusVestingData(address user, uint256 amount) external returns (bool);

    /**
     * @notice Creates earned bonus vesting data for multiple users in a single transaction.
     * @dev
     *  - Allocates and configures vesting data for each user and amount in the input arrays.
     *  - Emits an {EarnedBonusVestingDataCreated} event for each successfully created entry.
     *
     * Requirements:
     *  - Can only be called before vesting is started.
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - The `users` and `amounts` arrays must have the same length and must not be empty.
     *  - Each user address must not be zero.
     *  - Each amount must be greater than zero.
     *  - Vesting data for each user must not already exist.
     *
     * @param users Array of user addresses for which vesting data will be created.
     * @param amounts Array of amounts of earned bonuses to allocate to each user.
     * @return True if all vesting data entries were successfully created.
     */
    function batchCreateEarnBonusVestingData(
        address[] calldata users,
        uint256[] calldata amounts
    ) external returns (bool);

    /**
     * @notice Claims the available amount of tokens for the earned bonuses custody part.
     * @dev
     *  - Transfers the currently claimable tokens from the contract to the custody beneficiary.
     *  - Emits a {CustodyPartEarnedBonusesClaimed} event on successful claim.
     *
     * Requirements:
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - Vesting must have started.
     *  - There must be tokens available to claim.
     *
     * @return claimAmount The amount of tokens successfully claimed.
     */
    function claimCustodyPartEarnedBonuses() external returns (uint256 claimAmount);

    /**
     * @notice Claims the available amount of tokens for the reserves custody part.
     * @dev
     *  - Transfers the currently claimable tokens from the contract to the reserves beneficiary.
     *  - Emits a {CustodyPartReservesClaimed} event on successful claim.
     *
     * Requirements:
     *  - Only callable by an account with the ADMIN_ROLE.
     *  - Vesting must have started.
     *  - There must be tokens available to claim.
     *
     * @return claimAmount The amount of tokens successfully claimed.
     */
    function claimCustodyPartReserves() external returns (uint256 claimAmount);

    /**
     * @notice Claims the available amount of tokens for the caller's earned bonuses vesting.
     * @dev
     *  - Transfers the currently claimable tokens from the contract to the caller.
     *  - Emits an {EarnedBonusVestingDataClaimed} event on successful claim.
     *
     * Requirements:
     *  - Vesting must have started.
     *  - The caller must have a valid vesting entry.
     *  - There must be tokens available to claim.
     *
     * @return claimAmount The amount of tokens successfully claimed.
     */
    function claimEarnedBonusesVesting() external returns (uint256 claimAmount);
}
