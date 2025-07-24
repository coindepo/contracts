import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoPoolsVesting, ICoindepoPoolsVesting } from "@contracts";
import { ONE_DAY, ZERO_ADDRESS, ZERO_BN, ZERO_BYTES } from "@test-utils";
import {
  CoinDepoPoolsVestingConstructorArgs,
  DeployPoolsVestingResult,
  deployCoinDepoPoolsVesting,
} from "./CoindepoPoolsVesting.fixture.test";
import { createExpectedPool } from "./CoindepoPoolsVesting.helpers.test";

describe("Method: createPool: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, beneficiaryAccount: SignerWithAddress;
  let admin: string, notAdmin: string, beneficiary: string;
  let constructorArgs: CoinDepoPoolsVestingConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, beneficiaryAccount] = await ethers.getSigners();
    [admin, notAdmin, beneficiary] = [adminAccount, notAdminAccount, beneficiaryAccount].map(
      (account) => account.address,
    );
    constructorArgs = {
      admin,
      coinDepoToken: null,
    };
  });

  async function deployFixture(): Promise<
    DeployPoolsVestingResult & { defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct; startTimestamp: number }
  > {
    const deployResult = await deployCoinDepoPoolsVesting(adminAccount, constructorArgs);

    const DEFAULT_POOL_PARAMS: ICoindepoPoolsVesting.PoolParamsStruct = {
      poolName: ethers.encodeBytes32String("Team"),
      beneficiary,
      amount: parseEther("120000000"),
      initialUnlockX18: parseEther("0.05"), // 5%
      initialUnlockDelay: ONE_DAY * 365,
      vesting: 19,
    };

    const START_TIMESTAMP = (await time.latest()) + ONE_DAY;

    return { defaultPoolParams: DEFAULT_POOL_PARAMS, startTimestamp: START_TIMESTAMP, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();

        await expect(coinDepoPoolsVesting.connect(notAdminAccount).createPool(defaultPoolParams))
          .to.be.revertedWithCustomError(coinDepoPoolsVesting, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coinDepoPoolsVesting, coinDepoToken, defaultPoolParams, startTimestamp } =
          await loadFixture(deployFixture);

        await coinDepoToken.approve(coinDepoPoolsVesting.target, defaultPoolParams.amount);
        await coinDepoPoolsVesting.createPool(defaultPoolParams);
        await coinDepoPoolsVesting.start(startTimestamp);
        await time.increase(ONE_DAY);

        await expect(coinDepoPoolsVesting.createPool(defaultPoolParams)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "AlreadyStarted",
        );
      });
    });

    describe("When the pool name is zero bytes", () => {
      it("should revert with InvalidPoolName", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_NAME = {
          ...defaultPoolParams,
          poolName: ZERO_BYTES,
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_NAME),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolName");
      });
    });

    describe("When the pool beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_BENEFICIARY = {
          ...defaultPoolParams,
          beneficiary: ZERO_ADDRESS,
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_BENEFICIARY),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidAddress");
      });
    });

    describe("When the pool amount is zero", () => {
      it("should revert with InvalidPoolAmount", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_AMOUNT = {
          ...defaultPoolParams,
          amount: ZERO_BN,
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_AMOUNT),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolAmount");
      });
    });

    describe("When the initial unlock x18 is zero", () => {
      it("should revert with InvalidPoolInitialUnlockX18", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_INITIAL_UNLOCK_X18 = {
          ...defaultPoolParams,
          initialUnlockX18: ZERO_BN,
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_INITIAL_UNLOCK_X18),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolInitialUnlockX18");
      });
    });

    describe("When the initial unlock x18 gt 1e18", () => {
      it("should revert with InvalidPoolInitialUnlockX18", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_INITIAL_UNLOCK_X18 = {
          ...defaultPoolParams,
          initialUnlockX18: parseEther("1.000000000000000001"),
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_INITIAL_UNLOCK_X18),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolInitialUnlockX18");
      });
    });

    describe("When the vesting is zero", () => {
      it("should revert with InvalidVesting", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_VESTING = {
          ...defaultPoolParams,
          vesting: ZERO_BN,
        };

        await expect(
          coinDepoPoolsVesting.createPool(DEFAULT_POOL_VESTING_PARAMS_WITH_INVALID_VESTING),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidVesting");
      });
    });

    describe("When a lock with that name already exists", () => {
      it("should revert with LockAlreadyExists", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        await coinDepoPoolsVesting.createPool(defaultPoolParams);

        await expect(coinDepoPoolsVesting.createPool(defaultPoolParams)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "PoolAlreadyExists",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      defaultPoolParams = snapshot.defaultPoolParams;
      expectedPool = createExpectedPool(defaultPoolParams);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.createPool(defaultPoolParams);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a total lock amount increase on pool amount", async () => {
      const actualTotalLockAmount = await coinDepoPoolsVesting.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(defaultPoolParams.amount);
    });

    describe("Should emit events", () => {
      it("Events PoolCreated", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "PoolCreated")
          .withArgs(defaultPoolParams.poolName, expectedPool);
      });
    });
  });
});
