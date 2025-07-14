import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoSaleDistribution, CoinDepoToken } from "@contracts";
import { ONE_DAY, ONE_MONTH } from "@test-utils";
import {
  CoinDepoSaleDistributionConstructorArgs,
  deployCoinDepoSaleDistribution,
  DeploySaleDistributionResult,
} from "./CoindepoSaleDistribution.fixture.test";

describe("Method: start: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress;
  let admin: string, notAdmin: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount] = await ethers.getSigners();
    [admin, notAdmin] = [adminAccount, notAdminAccount].map((account) => account.address);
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
    DeploySaleDistributionResult & { startTimestamp: bigint; custodyPart: bigint }
  > {
    const deployResult = await deployCoinDepoSaleDistribution(adminAccount, constructorArgs);

    const startTimestamp = (await time.latest()) + ONE_DAY;
    const custodyPart = parseEther("10000000000000");

    return { startTimestamp: BigInt(startTimestamp), custodyPart, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with OwnableUnauthorizedAccount", async () => {
        const { coindepoSaleDistribution, startTimestamp } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoSaleDistribution.ADMIN_ROLE();

        await expect(coindepoSaleDistribution.connect(notAdminAccount).start(startTimestamp))
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoSaleDistribution, coinDepoToken, startTimestamp, custodyPart } =
          await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoSaleDistribution.target, custodyPart);
        await coindepoSaleDistribution.createCustodyPart(admin, custodyPart);
        await coindepoSaleDistribution.start(startTimestamp);

        await expect(coindepoSaleDistribution.start(startTimestamp)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "AlreadyStarted",
        );
      });
    });

    describe("When there are no pools created", () => {
      it("should revert with NoDistribution", async () => {
        const { coindepoSaleDistribution, startTimestamp } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.start(startTimestamp)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "NoDistribution",
        );
      });
    });

    describe("When start timestamp is less than current timestamp", () => {
      it("should revert with InvalidStartTimestamp", async () => {
        const { coindepoSaleDistribution, coinDepoToken, custodyPart } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoSaleDistribution.target, custodyPart);
        await coindepoSaleDistribution.createCustodyPart(admin, custodyPart);

        const INVALID_TIMESTAMP = (await time.latest()) - ONE_DAY;

        await expect(coindepoSaleDistribution.start(INVALID_TIMESTAMP)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "InvalidStartTimestamp",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let coinDepoToken: CoinDepoToken;
    let totalLockAmount: bigint;
    let expectedStartedAt: bigint;
    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      coinDepoToken = snapshot.coinDepoToken;
      totalLockAmount = snapshot.custodyPart;

      await coindepoSaleDistribution.createCustodyPart(admin, totalLockAmount);
      await coinDepoToken.approve(coindepoSaleDistribution.target, totalLockAmount);
      expectedStartedAt = BigInt((await time.latest()) + ONE_DAY);
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.start(expectedStartedAt);
    });

    it("should be a start status equal to expected", async () => {
      const actualStartStatus = await coindepoSaleDistribution.started();
      expect(actualStartStatus).to.equal(true);
    });

    it("should be a start time equal to expected", async () => {
      const actualStartedAt = await coindepoSaleDistribution.startedAt();
      expect(actualStartedAt).to.equal(expectedStartedAt);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [admin, coindepoSaleDistribution.target],
        [`-${totalLockAmount}`, totalLockAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingStarted", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingStarted")
          .withArgs(totalLockAmount, expectedStartedAt);
      });
    });
  });
});
