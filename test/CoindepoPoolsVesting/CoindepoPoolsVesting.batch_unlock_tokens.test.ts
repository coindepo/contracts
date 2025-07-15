import { expect } from "chai";
import { ethers } from "hardhat";
import { BytesLike, ContractTransactionResponse, parseEther } from "ethers";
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

describe("Method: batchUnlockTokens: ", () => {
  let adminAccount: SignerWithAddress,
    notAdminAccount: SignerWithAddress,
    beneficiaryOneAccount: SignerWithAddress,
    beneficiaryTwoAccount: SignerWithAddress,
    beneficiaryThreeAccount: SignerWithAddress,
    beneficiaryFourAccount: SignerWithAddress;
  let admin: string,
    notAdmin: string,
    beneficiaryOne: string,
    beneficiaryTwo: string,
    beneficiaryThree: string,
    beneficiaryFour: string;
  let constructorArgs: CoinDepoPoolsVestingConstructorArgs;

  before(async () => {
    [
      adminAccount,
      notAdminAccount,
      beneficiaryOneAccount,
      beneficiaryTwoAccount,
      beneficiaryThreeAccount,
      beneficiaryFourAccount,
    ] = await ethers.getSigners();
    [admin, notAdmin, beneficiaryOne, beneficiaryTwo, beneficiaryThree, beneficiaryFour] = [
      adminAccount,
      notAdminAccount,
      beneficiaryOneAccount,
      beneficiaryTwoAccount,
      beneficiaryThreeAccount,
      beneficiaryFourAccount,
    ].map((account) => account.address);
    constructorArgs = {
      admin,
      coinDepoToken: null,
    };
  });

  async function deployFixture(): Promise<
    DeployPoolsVestingResult & {
      defaultPoolsParams: ICoindepoPoolsVesting.PoolParamsStruct[];
      startTimestamp: number;
      poolsNames: BytesLike[];
      totalLockAmount: bigint;
      expectedPools: ICoindepoPoolsVesting.PoolStructOutput[];
    }
  > {
    const { coinDepoPoolsVesting, coinDepoToken } = await deployCoinDepoPoolsVesting(adminAccount, constructorArgs);

    const DEFAULT_POOLS_PARAMS: ICoindepoPoolsVesting.PoolParamsStruct[] = [
      {
        poolName: ethers.encodeBytes32String("Liquidity"),
        beneficiary: beneficiaryOne,
        amount: parseEther("200000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ZERO_BN,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Team"),
        beneficiary: beneficiaryTwo,
        amount: parseEther("120000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY * 365,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Marketing"),
        beneficiary: beneficiaryThree,
        amount: parseEther("50000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY,
        vesting: 19,
      },
      {
        poolName: ethers.encodeBytes32String("Charity"),
        beneficiary: beneficiaryFour,
        amount: parseEther("30000000"),
        initialUnlockX18: parseEther("0.05"), // 5%
        initialUnlockDelay: ONE_DAY,
        vesting: 19,
      },
    ];

    const START_TIMESTAMP = (await time.latest()) + ONE_DAY;

    const poolsNames = DEFAULT_POOLS_PARAMS.map(({ poolName }) => poolName);
    const totalLockAmount = DEFAULT_POOLS_PARAMS.reduce((acc, { amount }) => acc + BigInt(amount), ZERO_BN);

    await coinDepoToken.approve(coinDepoPoolsVesting.target, totalLockAmount);
    await coinDepoPoolsVesting.batchCreatePool(DEFAULT_POOLS_PARAMS);

    const EXPECTED_POOLS = DEFAULT_POOLS_PARAMS.map((pool) => createExpectedPool(pool));

    return {
      coinDepoPoolsVesting,
      coinDepoToken,
      defaultPoolsParams: DEFAULT_POOLS_PARAMS,
      startTimestamp: START_TIMESTAMP,
      poolsNames,
      totalLockAmount,
      expectedPools: EXPECTED_POOLS,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coinDepoPoolsVesting, poolsNames } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();

        await expect(coinDepoPoolsVesting.connect(notAdminAccount).batchUnlockTokens(poolsNames))
          .to.be.revertedWithCustomError(coinDepoPoolsVesting, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coinDepoPoolsVesting, poolsNames } = await loadFixture(deployFixture);

        await expect(coinDepoPoolsVesting.batchUnlockTokens(poolsNames)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "NotStarted",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolsParams: ICoindepoPoolsVesting.PoolParamsStruct[];
    let startTimestamp: number;
    let poolsNames: BytesLike[];
    let totalLockAmount: bigint;
    let createdPools: ICoindepoPoolsVesting.PoolStructOutput[];
    let expectedPools: ICoindepoPoolsVesting.PoolStructOutput[];
    let actualAvailableUnlockAmounts: bigint[];
    let expectedAvailableUnlockAmounts: bigint[];

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolsParams = snapshot.defaultPoolsParams;
      startTimestamp = snapshot.startTimestamp;
      poolsNames = snapshot.poolsNames;
      totalLockAmount = snapshot.totalLockAmount;
      createdPools = snapshot.expectedPools;
      expectedPools = createdPools.map(
        (pool, index) =>
          [...pool.slice(0, 6), defaultPoolsParams[index].amount] as ICoindepoPoolsVesting.PoolStructOutput,
      );

      await coinDepoPoolsVesting.start(startTimestamp);
      await time.increase(ONE_DAY + ONE_DAY * 366 + ONE_MONTH * 19);

      actualAvailableUnlockAmounts = await coinDepoPoolsVesting.getAvailableUnlockAmounts(poolsNames);
      expectedAvailableUnlockAmounts = defaultPoolsParams.map(({ amount }) => BigInt(amount));
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.batchUnlockTokens(poolsNames);
    });

    it("should be a pools equal to expected", async () => {
      for (let i = 0; i < defaultPoolsParams.length; i++) {
        const actualPool = await coinDepoPoolsVesting.getPool(poolsNames[i]);
        expect(actualPool).to.eql(expectedPools[i]);
      }
    });

    it("should be a available unlock amounts equal to expected amounts", () => {
      expect(actualAvailableUnlockAmounts).to.eql(expectedAvailableUnlockAmounts);
    });

    it("should change the balances of coindepo token correctly", async () => {
      for (let i = 0; i < defaultPoolsParams.length; i++) {
        await expect(result).to.changeTokenBalances(
          coinDepoToken,
          [coinDepoPoolsVesting.target, expectedPools[i][0]],
          [`-${totalLockAmount}`, expectedPools[i][1]],
        );
      }
    });
  });
});
