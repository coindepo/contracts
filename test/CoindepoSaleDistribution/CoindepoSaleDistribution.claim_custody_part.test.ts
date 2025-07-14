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
import { createCustodyPart } from "./CoindepoSaleDistribution.helpers";

describe("Method: claimCustodyPart: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, beneficiaryAccount: SignerWithAddress;
  let admin: string, notAdmin: string, beneficiary: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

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
    DeploySaleDistributionResult & {
      custodyPartAmount: bigint;
      expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    }
  > {
    const { coindepoSaleDistribution, coinDepoToken } = await deployCoinDepoSaleDistribution(
      adminAccount,
      constructorArgs,
    );

    const CUSTODY_PART_AMOUNT = parseEther("100000000");

    await coinDepoToken.approve(coindepoSaleDistribution, CUSTODY_PART_AMOUNT);
    await coindepoSaleDistribution.createCustodyPart(beneficiary, CUSTODY_PART_AMOUNT);

    const EXPECTED_CUSTODY_PART = createCustodyPart(
      beneficiary,
      CUSTODY_PART_AMOUNT,
      constructorArgs.phaseOneTotalX18,
      constructorArgs.phaseOneDuration,
      constructorArgs.phaseTwoWindowX18,
    );

    return {
      coindepoSaleDistribution,
      coinDepoToken,
      custodyPartAmount: CUSTODY_PART_AMOUNT,
      expectedCustodyPart: EXPECTED_CUSTODY_PART,
    };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoSaleDistribution.ADMIN_ROLE();

        await expect(coindepoSaleDistribution.connect(notAdminAccount).claimCustodyPart())
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting not started", () => {
      it("should revert with NotStarted", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.claimCustodyPart()).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "NotStarted",
        );
      });
    });
  });

  describe("When all parameters correct and vesting not started ", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedCustodyPart = [...createdCustodyPart] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY / 2);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[3] * 10n; // daily phase one * 10 days
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "CustodyPartClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started and 10 days of phase one passed and already claimed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[3] * 10n; // daily phase one * 10 days
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY * 11);
      await coindepoSaleDistribution.claimCustodyPart();

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(ZERO_BN);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${ZERO_BN}`, ZERO_BN],
      );
    });
  });

  describe("When all parameters correct, vesting started, phase one passed and 10 days of phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[2] + (createdCustodyPart[4] * 10n) / 30n; // phase one amount + 10 days phase two
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "CustodyPartClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, one window and 10 days of phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount =
        createdCustodyPart[2] + createdCustodyPart[4] + (createdCustodyPart[4] * 10n) / 30n; // phase one amount + window amount + 10 days phase two
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_DAY * 30 + ONE_DAY * 10);

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "CustodyPartClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });

  describe("When all parameters correct, vesting started, phase one passed, phase two passed", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let createdCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let expectedAvailableClaimAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;
    let actualAvailableClaimAmount: bigint;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      createdCustodyPart = snapshot.expectedCustodyPart;
      expectedAvailableClaimAmount = createdCustodyPart[1];
      expectedCustodyPart = [
        ...createdCustodyPart.slice(0, 5),
        expectedAvailableClaimAmount,
      ] as ICoindepoSaleDistribution.CustodyPartStructOutput;

      const START_TIMESTAMP = (await time.latest()) + ONE_DAY;
      await coindepoSaleDistribution.start(START_TIMESTAMP);
      await time.increase(ONE_DAY + ONE_DAY * 90 + ONE_MONTH * Number(constructorArgs.phaseTwoTotalWindows));

      actualAvailableClaimAmount = await coindepoSaleDistribution.getAvailableCustodyPartClaimAmount();
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.claimCustodyPart();
    });

    it("should be a custody part equal to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a available claim amount equal to zero", () => {
      expect(actualAvailableClaimAmount).to.equal(expectedAvailableClaimAmount);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [coindepoSaleDistribution.target, beneficiary],
        [`-${expectedAvailableClaimAmount}`, expectedAvailableClaimAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events CustodyPartClaimed", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "CustodyPartClaimed")
          .withArgs(expectedAvailableClaimAmount);
      });
    });
  });
});
