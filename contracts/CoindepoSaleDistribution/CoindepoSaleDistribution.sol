// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICoindepoSaleDistribution} from "./ICoindepoSaleDistribution.sol";

/**
 * @title CoindepoSaleDistribution
 * @author PixelPlex.inc
 * @notice Manages vesting and distribution of tokens for the Coindepo sale event.
 * @dev Uses a two-phase vesting logic: phase one claims daily for N days, phase two claims daily for M days.
 */
contract CoindepoSaleDistribution is ICoindepoSaleDistribution, AccessControl {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    uint256 public constant ONE_DAY = 1 days;
    uint256 public constant ONE_MONTH = 30 days;

    IERC20 public immutable coinDepoToken;

    bool private _started;
    uint256 private _startedAt;
    uint256 private _totalLockAmount;

    uint256 private immutable _phaseOneTotalX18;
    uint256 private immutable _phaseOneDuration;
    uint256 private immutable _phaseTwoTotalWindows;
    uint256 private immutable _phaseTwoWindowX18;

    CustodyPart private _custodyPart;
    mapping(address user => VestingData) private _userToVestingData;

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function started() external view returns (bool status) {
        return _started;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function startedAt() external view returns (uint256 timestamp) {
        return _startedAt;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function totalLockAmount() external view returns (uint256 amount) {
        return _totalLockAmount;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function phaseOneTotalX18() external view returns (uint256 phaseOneShareX18) {
        return _phaseOneTotalX18;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function phaseOneDuration() external view returns (uint256 duration) {
        return _phaseOneDuration;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function phaseTwoDuration() external view returns (uint256 duration) {
        return _phaseTwoTotalWindows * ONE_MONTH;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function phaseTwoTotalWindows() external view returns (uint256 countOfWindows) {
        return _phaseTwoTotalWindows;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function phaseTwoWindowX18() external view returns (uint256 windowShareX18) {
        return _phaseTwoWindowX18;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function getCustodyPart() external view returns (CustodyPart memory custodyPart) {
        return _custodyPart;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function getVestingDataByUser(address user) external view returns (VestingData memory vestingData) {
        return _userToVestingData[user];
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function getAvailableCustodyPartClaimAmount() external view returns (uint256 amount) {
        CustodyPart memory custodyPart = _custodyPart;
        amount = _availableToClaim(
            custodyPart.amount,
            custodyPart.phaseOneTotalAmount,
            custodyPart.phaseOneDaily,
            custodyPart.phaseTwoWindowAmount,
            custodyPart.withdrawn
        );
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function getAvailableUserClaimAmount(address user) external view returns (uint256 amount) {
        VestingData memory vestingData = _userToVestingData[user];
        require(vestingData.amount != 0, HasNoVesting());
        amount = _availableToClaim(
            vestingData.amount,
            vestingData.phaseOneTotalAmount,
            vestingData.phaseOneDaily,
            vestingData.phaseTwoWindowAmount,
            vestingData.withdrawn
        );
    }

    /**
     * @notice Initializes the contract with the specified parameters.
     * @dev Sets up roles, immutable references and global phase params.
     *
     * Requirements:
     *  - `admin_` must not be zero address.
     *  - `coinDepoToken_` must not be zero address.
     *  - Vesting parameters must be valid:
     *      - `phaseOneTotalX18_` > 0 and <= 1e18.
     *      - `phaseOneDuration_` > 0.
     *      - `phaseTwoTotalWindows_` > 0.
     *      - `phaseTwoWindowX18_` > 0 and <= 1e18.
     *      - (`phaseTwoTotalWindows_` * `phaseTwoWindowX18_`) == 1e18.
     *
     * @param admin_ The address to be granted admin rights.
     * @param coinDepoToken_ The ERC20 token used for distribution.
     * @param phaseOneTotalX18_ The X18 fixed-point ratio (parts per 1e18) of phase one allocation.
     * @param phaseOneDuration_ Duration of phase one in seconds.
     * @param phaseTwoTotalWindows_ Number of vesting windows in phase two.
     * @param phaseTwoWindowX18_ Fraction (X18) of the phase two allocation for each window
     *                           (sum of all windows must be 1e18).
     */
    constructor(
        address admin_,
        address coinDepoToken_,
        uint256 phaseOneTotalX18_,
        uint256 phaseOneDuration_,
        uint256 phaseTwoTotalWindows_,
        uint256 phaseTwoWindowX18_
    )
        onlyValidAddress(admin_)
        onlyValidAddress(coinDepoToken_)
        onlyValidPhasesConfiguration(phaseOneTotalX18_, phaseOneDuration_, phaseTwoTotalWindows_, phaseTwoWindowX18_)
    {
        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(ADMIN_ROLE, admin_);
        coinDepoToken = IERC20(coinDepoToken_);
        _phaseOneTotalX18 = phaseOneTotalX18_;
        _phaseOneDuration = phaseOneDuration_;
        _phaseTwoTotalWindows = phaseTwoTotalWindows_;
        _phaseTwoWindowX18 = phaseTwoWindowX18_;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function start(uint256 startTimestamp) external onlyRole(ADMIN_ROLE) onlyNotStarted returns (uint256 startedAt_) {
        uint256 totalLockAmount_ = _totalLockAmount;
        require(totalLockAmount_ != 0, NoDistribution());
        require(startTimestamp >= block.timestamp, InvalidStartTimestamp());
        _started = true;
        _startedAt = startedAt_ = startTimestamp;
        coinDepoToken.transferFrom(msg.sender, address(this), totalLockAmount_);
        emit VestingStarted(totalLockAmount_, startedAt_);
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function createCustodyPart(
        address beneficiary,
        uint256 amount
    )
        external
        onlyRole(ADMIN_ROLE)
        onlyNotStarted
        onlyValidAddress(beneficiary)
        onlyValidAmount(amount)
        returns (bool)
    {
        CustodyPart storage custodyPart = _custodyPart;
        require(_custodyPart.amount == 0, CustodyPartAlreadyExists());
        custodyPart.beneficiary = beneficiary;
        custodyPart.amount = amount;
        (uint256 phaseOneTotalAmount, uint256 phaseTwoTotalAmount) = _calculatePhasesAmount(amount);
        custodyPart.phaseOneTotalAmount = phaseOneTotalAmount;
        custodyPart.phaseOneDaily = (phaseOneTotalAmount * ONE_DAY) / _phaseOneDuration;
        custodyPart.phaseTwoWindowAmount = (phaseTwoTotalAmount * _phaseTwoWindowX18) / 1e18;
        _totalLockAmount += amount;
        emit CustodyPartCreated(custodyPart);
        return true;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function createVestingData(
        address user,
        uint256 amount
    ) external onlyNotStarted onlyRole(ADMIN_ROLE) returns (bool) {
        _createVestingData(user, amount);
        return true;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function batchCreateVestingData(
        address[] calldata users,
        uint256[] calldata amounts
    ) external onlyNotStarted onlyRole(ADMIN_ROLE) returns (bool) {
        uint256 length = users.length;
        require(length == amounts.length, InvalidBatchInput(length, amounts.length));
        for (uint256 i = 0; i < length; i++) {
            _createVestingData(users[i], amounts[i]);
        }
        return true;
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function claimCustodyPart() external onlyRole(ADMIN_ROLE) onlyStarted returns (uint256 claimAmount) {
        CustodyPart storage custodyPart = _custodyPart;
        claimAmount = _availableToClaim(
            custodyPart.amount,
            custodyPart.phaseOneTotalAmount,
            custodyPart.phaseOneDaily,
            custodyPart.phaseTwoWindowAmount,
            custodyPart.withdrawn
        );
        if (claimAmount != 0) {
            custodyPart.withdrawn = custodyPart.withdrawn + claimAmount;
            coinDepoToken.transfer(custodyPart.beneficiary, claimAmount);
            emit CustodyPartClaimed(claimAmount);
        }
    }

    /**
     * @inheritdoc ICoindepoSaleDistribution
     */
    function claimVesting() external onlyStarted returns (uint256 claimAmount) {
        address caller = msg.sender;
        VestingData storage vestingData = _userToVestingData[caller];
        require(vestingData.amount != 0, HasNoVesting());
        claimAmount = _availableToClaim(
            vestingData.amount,
            vestingData.phaseOneTotalAmount,
            vestingData.phaseOneDaily,
            vestingData.phaseTwoWindowAmount,
            vestingData.withdrawn
        );
        if (claimAmount != 0) {
            vestingData.withdrawn = vestingData.withdrawn + claimAmount;
            coinDepoToken.transfer(caller, claimAmount);
            emit VestingClaimed(caller, claimAmount);
        }
    }

    /**
     * @notice Creates and stores vesting data for a user.
     * @param user The address of the user.
     * @param amount The total vesting amount for the user.
     */
    function _createVestingData(address user, uint256 amount) private onlyValidAddress(user) onlyValidAmount(amount) {
        VestingData storage vestingData = _userToVestingData[user];
        require(vestingData.amount == 0, VestingDataAlreadyExists(user, vestingData));
        vestingData.amount = amount;
        (uint256 phaseOneTotalAmount, uint256 phaseTwoTotalAmount) = _calculatePhasesAmount(amount);
        vestingData.phaseOneTotalAmount = phaseOneTotalAmount;
        vestingData.phaseOneDaily = (phaseOneTotalAmount * ONE_DAY) / _phaseOneDuration;
        vestingData.phaseTwoWindowAmount = (phaseTwoTotalAmount * _phaseTwoWindowX18) / 1e18;
        _totalLockAmount += amount;
        emit VestingDataCreated(user, vestingData);
    }

    /**
     * @notice Calculates absolute token amounts for phase one and phase two vesting periods.
     * @dev Uses `_phaseOneTotalX18` as share (fixed point, 18 decimals) for phase one.
     * @param amount The total allocation to split into phases.
     * @return phaseOneTotalAmount The token amount for phase one.
     * @return phaseTwoTotalAmount The token amount for phase two.
     */
    function _calculatePhasesAmount(
        uint256 amount
    ) private view returns (uint256 phaseOneTotalAmount, uint256 phaseTwoTotalAmount) {
        phaseOneTotalAmount = (amount * _phaseOneTotalX18) / 1e18;
        phaseTwoTotalAmount = amount - phaseOneTotalAmount;
    }

    /**
     * @dev Internal function to calculate the currently claimable amount for a vesting entry.
     * @param amount Total allocation for the entry.
     * @param phaseOneTotalAmount Allocated amount for phase one.
     * @param phaseOneDaily Per-day claimable amount for phase one.
     * @param phaseTwoWindowAmount Per-window claimable amount for phase two.
     * @param withdrawn Already withdrawn amount.
     * @return claimAmount The currently available amount to claim.
     */
    function _availableToClaim(
        uint256 amount,
        uint256 phaseOneTotalAmount,
        uint256 phaseOneDaily,
        uint256 phaseTwoWindowAmount,
        uint256 withdrawn
    ) private view returns (uint256 claimAmount) {
        uint256 timestamp = block.timestamp;
        uint256 phaseOneStartTimestamp = _startedAt;
        uint256 phaseTwoStartTimestamp = phaseOneStartTimestamp + _phaseOneDuration;
        uint256 phaseTwoEndTimestamp = phaseTwoStartTimestamp + ONE_MONTH * _phaseTwoTotalWindows;
        if (timestamp < phaseOneStartTimestamp) return 0;
        else if (timestamp >= phaseTwoEndTimestamp) return amount - withdrawn;
        else if (timestamp < phaseTwoStartTimestamp) {
            uint256 closedDaysInPhaseOne = (timestamp - phaseOneStartTimestamp) / ONE_DAY;
            claimAmount = phaseOneDaily * closedDaysInPhaseOne;
        } else {
            claimAmount = phaseOneTotalAmount; // phase one amount
            uint256 passedTimeInPhaseTwo = timestamp - phaseTwoStartTimestamp;
            uint256 closedWindowsInPhaseTwo = passedTimeInPhaseTwo / ONE_MONTH; // number of fully elapsed phase two windows
            uint256 closedDaysInCurrentWindow = (passedTimeInPhaseTwo % ONE_MONTH) / ONE_DAY; // number of closed days in current window
            claimAmount += phaseTwoWindowAmount * closedWindowsInPhaseTwo; // amount for closed windows
            claimAmount += (phaseTwoWindowAmount * closedDaysInCurrentWindow) / (ONE_MONTH / ONE_DAY); // amount for closed days in current window
        }
        claimAmount = claimAmount <= withdrawn ? 0 : claimAmount - withdrawn;
    }

    /**
     * @notice Checks the correctness of vesting phase parameters.
     * @dev Ensures that:
     *  - phaseOneTotalX18_ is not zero (non-zero phase one ratio, X18 fixed point).
     *  - phaseOneDuration_ is not zero (non-zero phase one duration).
     *  - phaseTwoTotalWindows_ is not zero (non-zero number of phase two windows).
     *  - phaseTwoWindowX18_ is not zero (non-zero window share for phase two).
     *  - The sum of all phase two windows strictly equals 1e18 (i.e. 100% of phase two allocation is distributed).
     * @param phaseOneTotalX18_ Ratio of phase one allocation, X18 fixed point.
     * @param phaseOneDuration_ Duration of phase one in seconds.
     * @param phaseTwoTotalWindows_ Number of vesting windows in phase two.
     * @param phaseTwoWindowX18_ Fraction of phase two allocation per window, X18 fixed point.
     */
    modifier onlyValidPhasesConfiguration(
        uint256 phaseOneTotalX18_,
        uint256 phaseOneDuration_,
        uint256 phaseTwoTotalWindows_,
        uint256 phaseTwoWindowX18_
    ) {
        require(
            phaseOneTotalX18_ != 0 &&
                phaseOneTotalX18_ <= 1e18 &&
                phaseOneDuration_ != 0 &&
                phaseTwoTotalWindows_ != 0 &&
                phaseTwoWindowX18_ != 0 &&
                phaseTwoWindowX18_ <= 1e18 &&
                phaseTwoTotalWindows_ * phaseTwoWindowX18_ == 1e18,
            InvalidPhasesConfiguration(phaseOneTotalX18_, phaseOneDuration_, phaseTwoTotalWindows_, phaseTwoWindowX18_)
        );
        _;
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
     * @notice Modifier that checks that the passed amount is not zero.
     * @dev Checks that `amount` is greater than zero.
     * @param amount Amount to check.
     */
    modifier onlyValidAmount(uint256 amount) {
        require(amount != 0, InvalidAmount());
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
