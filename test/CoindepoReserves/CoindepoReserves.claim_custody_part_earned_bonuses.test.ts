import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoReserves, CoinDepoToken, ICoindepoSaleDistribution } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  DeployReservesResult,
  CoinDepoReservesConstructorArgs,
  deployCoinDepoReserves,
} from "./CoindepoReserves.fixture.test";
import { createCustodyPart } from "./CoindepoReserves.helpers.test";

describe("Method: claimCustodyPartEarnedBonuses: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, beneficiaryAccount: SignerWithAddress;
  let admin: string, notAdmin: string, beneficiary: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, beneficiaryAccount] = await ethers.getSigners();
    [admin, notAdmin, beneficiary] = [adminAccount, notAdminAccount, beneficiaryAccount].map(
      (account) => account.address,
    );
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
      custodyPartAmount: bigint;
      expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    }
  > {
    const { coindepoReserves, coinDepoToken } = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const CUSTODY_PART_AMOUNT = parseEther("100000000");

    await coinDepoToken.approve(coindepoReserves, CUSTODY_PART_AMOUNT);
    await coindepoReserves.createCustodyPartEarnedBonuses(beneficiary, CUSTODY_PART_AMOUNT);

    const EXPECTED_CUSTODY_PART = createCustodyPart(
      beneficiary,
      CUSTODY_PART_AMOUNT,
      constructorArgs.phaseOneTotalX18,
      constructorArgs.phaseOneDuration,
      constructorArgs.phaseTwoWindowX18,
    );

    return {
      coindepoReserves,
      coinDepoToken,
      custodyPartAmount: CUSTODY_PART_AMOUNT,
      expectedCustodyPart: EXPECTED_CUSTODY_PART,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(coindepoReserves.connect(notAdminAccount).claimCustodyPartEarnedBonuses())
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(coindepoReserves.claimCustodyPartEarnedBonuses()).to.be.revertedWithCustomError(
          coindepoReserves,
          "NotStarted",
        );
      });
    });
  });

  describe("When all parameters correct and vesting not started ", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedCustodyPart = [...createdCustodyPart] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY / 2);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[3] * 10n; // daily phase one * 10 days
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartEarnedBonusesClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "CustodyPartEarnedBonusesClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed and already claimed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[3] * 10n; // daily phase one * 10 days
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);
      await coindepoReserves.claimCustodyPartEarnedBonuses();

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started, phase one passed and 10 days of phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[2] + (createdCustodyPart[4] * 10n) / 30n; // phase one amount + 10 days phase two
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartEarnedBonusesClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "CustodyPartEarnedBonusesClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, one window and 10 days of phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount =
        createdCustodyPart[2] + createdCustodyPart[4] + (createdCustodyPart[4] * 10n) / 30n; // phase one amount + window amount + 10 days phase two
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 30 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartEarnedBonusesClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "CustodyPartEarnedBonusesClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, phase two passed", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[1];
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoReserves.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_MONTH * Number(constructorArgs.phaseTwoTotalWindows));

      actualAvailableClaimAmount = await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoReserves.claimCustodyPartEarnedBonuses();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoReserves.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartEarnedBonusesClaimed", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "CustodyPartEarnedBonusesClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });
});
