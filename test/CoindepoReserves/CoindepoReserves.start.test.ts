import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoReserves, CoinDepoToken } from "@contracts";
import { ONE_DAY, ONE_MONTH } from "@test-utils";
import {
  CoinDepoReservesConstructorArgs,
  deployCoinDepoReserves,
  DeployReservesResult,
} from "./CoindepoReserves.fixture.test";

describe("Method: start: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress;
  let admin: string, notAdmin: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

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

  async function deployFixture(): Promise<DeployReservesResult & { startTimestamp: bigint; custodyPart: bigint }> {
    const deployResult = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const startTimestamp = (await time.latest()) + ONE_DAY;
    const custodyPart = parseEther("10000000000000");

    return { startTimestamp: BigInt(startTimestamp), custodyPart, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with OwnableUnauthorizedAccount", async () => {
        const { coindepoReserves, startTimestamp } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(coindepoReserves.connect(notAdminAccount).start(startTimestamp))
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoReserves, coinDepoToken, startTimestamp, custodyPart } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoReserves.target, custodyPart);
        await coindepoReserves.createCustodyPartEarnedBonuses(admin, custodyPart);
        await coindepoReserves.start(startTimestamp);

        await expect(coindepoReserves.start(startTimestamp)).to.be.revertedWithCustomError(
          coindepoReserves,
          "AlreadyStarted",
        );
      });
    });

    describe("When there are no pools created", () => {
      it("should revert with NoReserves", async () => {
        const { coindepoReserves, startTimestamp } = await loadFixture(deployFixture);

        await expect(coindepoReserves.start(startTimestamp)).to.be.revertedWithCustomError(
          coindepoReserves,
          "NoReserves",
        );
      });
    });

    describe("When start timestamp is less than current timestamp", () => {
      it("should revert with InvalidStartTimestamp", async () => {
        const { coindepoReserves, coinDepoToken, custodyPart } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoReserves.target, custodyPart);
        await coindepoReserves.createCustodyPartEarnedBonuses(admin, custodyPart);

        const INVALID_TIMESTAMP = (await time.latest()) - ONE_DAY;

        await expect(coindepoReserves.start(INVALID_TIMESTAMP)).to.be.revertedWithCustomError(
          coindepoReserves,
          "InvalidStartTimestamp",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoReserves: CoindepoReserves;
    let coinDepoToken: CoinDepoToken;
    let totalLockAmount: bigint;
    let expectedStartedAt: bigint;
    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      coinDepoToken = snapshot.coinDepoToken;
      totalLockAmount = snapshot.custodyPart;

      await coindepoReserves.createCustodyPartEarnedBonuses(admin, totalLockAmount);
      await coinDepoToken.approve(coindepoReserves.target, totalLockAmount);
      expectedStartedAt = BigInt((await time.latest()) + ONE_DAY);
    });

    it("should be success", async () => {
      result = await coindepoReserves.start(expectedStartedAt);
    });

    it("should be a start status equal to expected", async () => {
      const actualStartStatus = await coindepoReserves.started();
      expect(actualStartStatus).to.equal(true);
    });

    it("should be a start time equal to expected", async () => {
      const actualStartedAt = await coindepoReserves.startedAt();
      expect(actualStartedAt).to.equal(expectedStartedAt);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [admin, coindepoReserves.target],
        [`-${totalLockAmount}`, totalLockAmount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingStarted", async () => {
        await expect(result).to.emit(coindepoReserves, "VestingStarted").withArgs(totalLockAmount, expectedStartedAt);
      });
    });
  });
});
