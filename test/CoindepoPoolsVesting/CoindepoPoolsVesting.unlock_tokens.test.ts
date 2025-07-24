import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoPoolsVesting, CoinDepoToken, ICoindepoPoolsVesting } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  CoinDepoPoolsVestingConstructorArgs,
  DeployPoolsVestingResult,
  deployCoinDepoPoolsVesting,
} from "./CoindepoPoolsVesting.fixture.test";
import { createExpectedPool } from "./CoindepoPoolsVesting.helpers.test";

describe("Method: unlockTokens: ", () => {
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
    DeployPoolsVestingResult & {
      defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
      startTimestamp: number;
      expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    }
  > {
    const { coinDepoPoolsVesting, coinDepoToken } = await deployCoinDepoPoolsVesting(adminAccount, constructorArgs);

    const DEFAULT_POOL_PARAMS: ICoindepoPoolsVesting.PoolParamsStruct = {
      poolName: ethers.encodeBytes32String("Team"),
      beneficiary,
      amount: parseEther("120000000"),
      initialUnlockX18: parseEther("0.05"), // 5%
      initialUnlockDelay: ONE_DAY * 365,
      vesting: 19,
    };

    await coinDepoToken.approve(coinDepoPoolsVesting.target, DEFAULT_POOL_PARAMS.amount);
    await coinDepoPoolsVesting.createPool(DEFAULT_POOL_PARAMS);

    const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
    const EXPECTED_POOL = createExpectedPool(DEFAULT_POOL_PARAMS);

    return {
      coinDepoPoolsVesting,
      coinDepoToken,
      defaultPoolParams: DEFAULT_POOL_PARAMS,
      startTimestamp: START_TIMESTAMP,
      expectedPool: EXPECTED_POOL,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();

        await expect(coinDepoPoolsVesting.connect(notAdminAccount).unlockTokens(defaultPoolParams.poolName))
          .to.be.revertedWithCustomError(coinDepoPoolsVesting, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coinDepoPoolsVesting, defaultPoolParams } = await loadFixture(deployFixture);

        await expect(coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "NotStarted",
        );
      });
    });

    describe("When the pool name is invalid", () => {
      it("should revert with InvalidPoolName", async () => {
        const { coinDepoPoolsVesting, startTimestamp } = await loadFixture(deployFixture);

        await coinDepoPoolsVesting.start(startTimestamp);
        await time.increase(ONE_DAY);

        await expect(
          coinDepoPoolsVesting.unlockTokens(ethers.hexlify(ethers.randomBytes(32))),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolName");
      });
    });

    describe("When they're trying to get available unlock amount by invalid pool name", () => {
      it("should revert with InvalidPoolName", async () => {
        const { coinDepoPoolsVesting } = await loadFixture(deployFixture);

        await expect(
          coinDepoPoolsVesting.getAvailableUnlockAmount(ethers.hexlify(ethers.randomBytes(32))),
        ).to.be.revertedWithCustomError(coinDepoPoolsVesting, "InvalidPoolName");
      });
    });
  });

  describe("When all parameters correct and initial unlock delay don't passed", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let createdPool: ICoindepoPoolsVesting.PoolStructOutput;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    let actualAvailableUnlockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;
      createdPool = snapshot.expectedPool;
      expectedPool = [...createdPool] as ICoindepoPoolsVesting.PoolStructOutput;

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY);

      actualAvailableUnlockAmount = await coinDepoPoolsVesting.getAvailableUnlockAmount(defaultPoolParams.poolName);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a available unlock amount equal to zero", () => {
      expect(actualAvailableUnlockAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coinDepoPoolsVesting.target, defaultPoolParams.beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct and initial unlock delay passed", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let createdPool: ICoindepoPoolsVesting.PoolStructOutput;
    let initialUnlockAmount: bigint;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    let actualAvailableUnlockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;
      createdPool = snapshot.expectedPool;
      initialUnlockAmount = createdPool[2];
      expectedPool = [...createdPool.slice(0, 6), initialUnlockAmount] as ICoindepoPoolsVesting.PoolStructOutput;

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY + ONE_DAY * 365);

      actualAvailableUnlockAmount = await coinDepoPoolsVesting.getAvailableUnlockAmount(defaultPoolParams.poolName);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a available unlock amount equal to initial unlock amount", () => {
      expect(actualAvailableUnlockAmount).to.equal(initialUnlockAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coinDepoPoolsVesting.target, defaultPoolParams.beneficiary],
        [`-${initialUnlockAmount}`, initialUnlockAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events Unlocked", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "Unlocked")
          .withArgs(defaultPoolParams.poolName, initialUnlockAmount);
      });
    });
  });

  describe("When all parameters correct and initial unlock delay passed and two vesting period passed", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let createdPool: ICoindepoPoolsVesting.PoolStructOutput;
    let expectedUnlockAmount: bigint;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    let actualAvailableUnlockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;
      createdPool = snapshot.expectedPool;
      const initialUnlockAmount = createdPool[2];
      const monthlyUnlockAmount = createdPool[5];
      expectedUnlockAmount = initialUnlockAmount + monthlyUnlockAmount * 2n;
      expectedPool = [...createdPool.slice(0, 6), expectedUnlockAmount] as ICoindepoPoolsVesting.PoolStructOutput;

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY + ONE_DAY * 365 + ONE_MONTH * 2);

      actualAvailableUnlockAmount = await coinDepoPoolsVesting.getAvailableUnlockAmount(defaultPoolParams.poolName);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a available unlock amount equal to expected unlock amount", () => {
      expect(actualAvailableUnlockAmount).to.equal(expectedUnlockAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coinDepoPoolsVesting.target, defaultPoolParams.beneficiary],
        [`-${expectedUnlockAmount}`, expectedUnlockAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events Unlocked", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "Unlocked")
          .withArgs(defaultPoolParams.poolName, expectedUnlockAmount);
      });
    });
  });

  describe("When all parameters correct and initial unlock delay passed and all vesting period passed", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let createdPool: ICoindepoPoolsVesting.PoolStructOutput;
    let expectedUnlockAmount: bigint;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    let actualAvailableUnlockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;
      createdPool = snapshot.expectedPool;
      const monthlyUnlockAmount = createdPool[5];
      expectedUnlockAmount = monthlyUnlockAmount * 17n;
      expectedPool = [...createdPool.slice(0, 6), defaultPoolParams.amount] as ICoindepoPoolsVesting.PoolStructOutput;

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY + ONE_DAY * 365 + ONE_MONTH * 2);
      await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
      await time.increase(ONE_MONTH * 17);

      actualAvailableUnlockAmount = await coinDepoPoolsVesting.getAvailableUnlockAmount(defaultPoolParams.poolName);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a available unlock amount equal to expected unlock amount", () => {
      expect(actualAvailableUnlockAmount).to.equal(expectedUnlockAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coinDepoPoolsVesting.target, defaultPoolParams.beneficiary],
        [`-${expectedUnlockAmount}`, expectedUnlockAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events Unlocked", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "Unlocked")
          .withArgs(defaultPoolParams.poolName, expectedUnlockAmount);
      });
    });
  });

  describe("When all parameters correct and already full unlocked", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let createdPool: ICoindepoPoolsVesting.PoolStructOutput;
    let expectedPool: ICoindepoPoolsVesting.PoolStructOutput;
    let actualAvailableUnlockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;
      createdPool = snapshot.expectedPool;
      expectedPool = [...createdPool.slice(0, 6), defaultPoolParams.amount] as ICoindepoPoolsVesting.PoolStructOutput;

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY + ONE_DAY * 366 + ONE_MONTH * 19);
      await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);

      actualAvailableUnlockAmount = await coinDepoPoolsVesting.getAvailableUnlockAmount(defaultPoolParams.poolName);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.unlockTokens(defaultPoolParams.poolName);
    });

    it("should be a pool equal to expected", async () => {
      const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolParams.poolName);
      expect(actualPool).to.eql(expectedPool);
    });

    it("should be a available unlock amount equal to expected unlock amount", () => {
      expect(actualAvailableUnlockAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coinDepoPoolsVesting.target, defaultPoolParams.beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });
});
