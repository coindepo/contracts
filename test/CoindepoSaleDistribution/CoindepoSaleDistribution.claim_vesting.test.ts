import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoSaleDistribution, CoinDepoToken, ICoindepoSaleDistribution } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  DeploySaleDistributionResult,
  CoinDepoSaleDistributionConstructorArgs,
  deployCoinDepoSaleDistribution,
} from "./CoindepoSaleDistribution.fixture.test";
import { createVestingData } from "./CoindepoSaleDistribution.helpers";

describe("Method: claimVesting: ", () => {
  let adminAccount: SignerWithAddress, notUserAccount: SignerWithAddress, userAccount: SignerWithAddress;
  let admin: string, user: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

  before(async () => {
    [adminAccount, notUserAccount, userAccount] = await ethers.getSigners();
    [admin, user] = [adminAccount, userAccount].map((account) => account.address);
    constructorArgs = {
      admin,
      coinDepoToken: null,
      phaseOneTotalX18: parseEther("0.25"), // 25%
      phaseOneDuration: ONE_MONTH * 3, // 90 days
      phaseTwoTotalWindows: 20,
      phaseTwoWindowX18: parseEther("0.05"), // 5%
    };
  });

  async function deployFixture(): Promise<
    DeploySaleDistributionResult & {
      userAmount: bigint;
      expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    }
  > {
    const { coindepoSaleDistribution, coinDepoToken } = await deployCoinDepoSaleDistribution(
      adminAccount,
      constructorArgs,
    );

    const USER_AMOUNT = parseEther("1000");

    await coinDepoToken.approve(coindepoSaleDistribution, USER_AMOUNT);
    await coindepoSaleDistribution.createVestingData(user, USER_AMOUNT);

    const EXPECTED_USER_VESTING_DATA = createVestingData(
      USER_AMOUNT,
      constructorArgs.phaseOneTotalX18,
      constructorArgs.phaseOneDuration,
      constructorArgs.phaseTwoWindowX18,
    );

    return {
      coindepoSaleDistribution,
      coinDepoToken,
      userAmount: USER_AMOUNT,
      expectedUserVestingData: EXPECTED_USER_VESTING_DATA,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.claimVesting()).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "NotStarted",
        );
      });
    });

    describe("When user has no vesting data", () => {
      it("should revert with HasNoVesting", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
        await coindepoSaleDistribution.start(START_TIMESTAMP);
        await time.increase(ONE_DAY);

        await expect(coindepoSaleDistribution.connect(notUserAccount).claimVesting())
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "HasNoVesting")
          .withArgs();
      });
    });

    describe("When user has no vesting data in getter", () => {
      it("should revert with HasNoVesting", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.getAvailableUserClaimAmount(notUserAccount.address))
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "HasNoVesting")
          .withArgs();
      });
    });
  });

  describe("When all parameters correct and vesting not started ", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedUserVestingData = [...createdUserVestingData] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY / 2);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[2] * 10n; // daily phase one * 10 days
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed and already claimed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[2] * 10n; // daily phase one * 10 days
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);
      await coindepoSaleDistribution.connect(userAccount).claimVesting();

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started, phase one passed and 10 days of phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[1] + (createdUserVestingData[3] * 10n) / 30n; // phase one amount + 10 days phase two
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, one window and 10 days of phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount =
        createdUserVestingData[1] + createdUserVestingData[3] + (createdUserVestingData[3] * 10n) / 30n; // phase one amount + window amount + 10 days phase two
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 30 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[0];
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.VestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_MONTH * Number(constructorArgs.phaseTwoTotalWindows));

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableUserClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.connect(userAccount).claimVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });
});
