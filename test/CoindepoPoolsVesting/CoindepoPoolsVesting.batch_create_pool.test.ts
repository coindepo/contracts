import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoPoolsVesting, ICoindepoPoolsVesting } from "@contracts";
import { ONE_DAY, ZERO_BN } from "@test-utils";
import {
  CoinDepoPoolsVestingConstructorArgs,
  DeployPoolsVestingResult,
  deployCoinDepoPoolsVesting,
} from "./CoindepoPoolsVesting.fixture.test";
import { createExpectedPool } from "./CoindepoPoolsVesting.helpers.test";

describe("Method: batchCreatePool: ", () => {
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
    DeployPoolsVestingResult & { defaultPoolsParams: ICoindepoPoolsVesting.PoolParamsStruct[]; startTimestamp: number }
  > {
    const deployResult = await deployCoinDepoPoolsVesting(adminAccount, constructorArgs);

    const DEFAULT_POOLS_PARAMS: ICoindepoPoolsVesting.PoolParamsStruct[] = [
      {
        poolName: ethers.encodeBytes32String("Liquidity"),
        beneficiary,
        amount: parseEther("200000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ZERO_BN,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Team"),
        beneficiary,
        amount: parseEther("120000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY * 365,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Marketing"),
        beneficiary,
        amount: parseEther("50000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Charity"),
        beneficiary,
        amount: parseEther("30000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY,
        vesting: 19,
      },
    ];

    const START_TIMESTAMP = (await time.latest()) + ONE_DAY;

    return { defaultPoolsParams: DEFAULT_POOLS_PARAMS, startTimestamp: START_TIMESTAMP, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coinDepoPoolsVesting, defaultPoolsParams } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();

        await expect(coinDepoPoolsVesting.connect(notAdminAccount).batchCreatePool(defaultPoolsParams))
          .to.be.revertedWithCustomError(coinDepoPoolsVesting, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coinDepoPoolsVesting, coinDepoToken, defaultPoolsParams, startTimestamp } =
          await loadFixture(deployFixture);

        await coinDepoToken.approve(coinDepoPoolsVesting.target, defaultPoolsParams[0].amount);
        await coinDepoPoolsVesting.createPool(defaultPoolsParams[0]);
        await coinDepoPoolsVesting.start(startTimestamp);
        await time.increase(ONE_DAY);

        await expect(coinDepoPoolsVesting.batchCreatePool(defaultPoolsParams)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "AlreadyStarted",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let defaultPoolsParams: ICoindepoPoolsVesting.PoolParamsStruct[];
    let expectedPools: ICoindepoPoolsVesting.PoolStructOutput[];
    let expectedTotalLockAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      defaultPoolsParams = snapshot.defaultPoolsParams;
      expectedPools = defaultPoolsParams.map((params) => createExpectedPool(params));
      expectedTotalLockAmount = defaultPoolsParams.reduce((acc, { amount }) => acc + BigInt(amount), ZERO_BN);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.batchCreatePool(defaultPoolsParams);
    });

    it("should be a pool equal to expected", async () => {
      for (let i = 0; i < defaultPoolsParams.length; i++) {
        const actualPool = await coinDepoPoolsVesting.getPool(defaultPoolsParams[i].poolName);
        expect(actualPool).to.eql(expectedPools[i]);
      }
    });

    it("should be a total lock amount increase on pool amount", async () => {
      const actualTotalLockAmount = await coinDepoPoolsVesting.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(expectedTotalLockAmount);
    });

    describe("Should emit events", () => {
      it("Events PoolCreated", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "PoolCreated")
          .withArgs(defaultPoolsParams[0].poolName, expectedPools[0])
          .to.emit(coinDepoPoolsVesting, "PoolCreated")
          .withArgs(defaultPoolsParams[1].poolName, expectedPools[1])
          .to.emit(coinDepoPoolsVesting, "PoolCreated")
          .withArgs(defaultPoolsParams[2].poolName, expectedPools[2]);
      });
    });
  });
});
