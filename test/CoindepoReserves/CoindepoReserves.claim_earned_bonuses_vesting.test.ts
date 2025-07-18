import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoReserves, CoinDepoToken, ICoindepoReserves } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  DeployReservesResult,
  CoinDepoReservesConstructorArgs,
  deployCoinDepoReserves,
} from "./CoindepoReserves.fixture.test";
import { createEarnBonusVestingData } from "./CoindepoReserves.helpers.test";

describe("Method: claimEarnedBonusVesting: ", () => {
  let adminAccount: SignerWithAddress, notUserAccount: SignerWithAddress, userAccount: SignerWithAddress;
  let admin: string, user: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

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
    DeployReservesResult & {
      userAmount: bigint;
      expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    }
  > {
    const { coindepoReserves, coinDepoToken } = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const USER_AMOUNT = parseEther("1000");

    await coinDepoToken.approve(coindepoReserves, USER_AMOUNT);
    await coindepoReserves.createEarnBonusVestingData(user, USER_AMOUNT);

    const EXPECTED_USER_VESTING_DATA = createEarnBonusVestingData(
      USER_AMOUNT,
      constructorArgs.phaseOneTotalX18,
      constructorArgs.phaseOneDuration,
      constructorArgs.phaseTwoWindowX18,
    );

    return {
      coindepoReserves,
      coinDepoToken,
      userAmount: USER_AMOUNT,
      expectedUserVestingData: EXPECTED_USER_VESTING_DATA,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(coindepoReserves.claimEarnedBonusesVesting()).to.be.revertedWithCustomError(
          coindepoReserves,
          "NotStarted",
        );
      });
    });

    describe("When user has no vesting data", () => {
      it("should revert with HasNoVesting", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
        await coindepoReserves.start(START_TIMESTAMP);
        await time.increase(ONE_DAY);

        await expect(coindepoReserves.connect(notUserAccount).claimEarnedBonusesVesting())
          .to.be.revertedWithCustomError(coindepoReserves, "HasNoVesting")
          .withArgs();
      });
    });

    describe("When user has no vesting data in getter", () => {
      it("should revert with HasNoVesting", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(coindepoReserves.getAvailableUserEarnedBonusClaimAmount(notUserAccount.address))
          .to.be.revertedWithCustomError(coindepoReserves, "HasNoVesting")
          .withArgs();
      });
    });
  });

  describe("When all parameters correct and vesting not started ", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedUserVestingData = [...createdUserVestingData] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY / 2);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[2] * 10n; // daily phase one * 10 days
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed and already claimed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[2] * 10n; // daily phase one * 10 days
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);
      await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started, phase one passed and 10 days of phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[1] + (createdUserVestingData[3] * 10n) / 30n; // phase one amount + 10 days phase two
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, one window and 10 days of phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount =
        createdUserVestingData[1] + createdUserVestingData[3] + (createdUserVestingData[3] * 10n) / 30n; // phase one amount + window amount + 10 days phase two
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 30 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedUserVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdUserVestingData = snapshot.expectedUserVestingData;
      expectedAvailableClaimAmount = createdUserVestingData[0];
      expectedUserVestingData = [
        ...createdUserVestingData.slice(0, 4),
        expectedAvailableClaimAmount,
      ] as ICoindepoReserves.EarnedBonusVestingDataStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_MONTH * Number(constructorArgs.phaseTwoTotalWindows));

      actualAvailableClaimAmount = await coindepoReserves.getAvailableUserEarnedBonusClaimAmount(user);
    });

    it("should be success", async () => {
      result = await coindepoReserves.connect(userAccount).claimEarnedBonusesVesting();
    });

    it("should be a user vesting data equal to expected", async () => {
      const actualUserVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualUserVestingData).to.eql(expectedUserVestingData);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, user],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataClaimed")
          .withArgs(user, expectedAvailableClaimAmount);
      });
    });
  });
});
