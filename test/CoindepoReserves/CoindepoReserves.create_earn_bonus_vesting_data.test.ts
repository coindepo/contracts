import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoReserves, ICoindepoReserves } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_ADDRESS, ZERO_BN } from "@test-utils";
import {
  CoinDepoReservesConstructorArgs,
  deployCoinDepoReserves,
  DeployReservesResult,
} from "./CoindepoReserves.fixture.test";
import { createEarnBonusVestingData } from "./CoindepoReserves.helpers.test";

describe("Method: createEarnBonusVestingData: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, userAccount: SignerWithAddress;
  let admin: string, notAdmin: string, user: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, userAccount] = await ethers.getSigners();
    [admin, notAdmin, user] = [adminAccount, notAdminAccount, userAccount].map((account) => account.address);
    constructorArgs = {
      admin,
      coinDepoToken: null,
      phaseOneTotalX18: parseEther("0.25"), // 25%
      phaseOneDuration: ONE_MONTH * 3, // 90 days
      phaseTwoTotalWindows: 20,
      phaseTwoWindowX18: parseEther("0.05"), // 5%
    };
  });

  async function deployFixture(): Promise<DeployReservesResult & { userBonusAmount: bigint }> {
    const deployResult = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const USER_BONUS_AMOUNT = parseEther("1000");

    return { userBonusAmount: USER_BONUS_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoReserves, userBonusAmount } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(coindepoReserves.connect(notAdminAccount).createEarnBonusVestingData(user, userBonusAmount))
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoReserves, coinDepoToken, userBonusAmount } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoReserves.target, userBonusAmount);
        await coindepoReserves.createEarnBonusVestingData(user, userBonusAmount);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoReserves.start(nextDay);

        await expect(coindepoReserves.createEarnBonusVestingData(user, userBonusAmount)).to.be.revertedWithCustomError(
          coindepoReserves,
          "AlreadyStarted",
        );
      });
    });

    describe("When the beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coindepoReserves, userBonusAmount } = await loadFixture(deployFixture);

        await expect(
          coindepoReserves.createEarnBonusVestingData(ZERO_ADDRESS, userBonusAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "InvalidAddress");
      });
    });

    describe("When the amount is zero address", () => {
      it("should revert with InvalidAmount", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(coindepoReserves.createEarnBonusVestingData(user, ZERO_BN)).to.be.revertedWithCustomError(
          coindepoReserves,
          "InvalidAmount",
        );
      });
    });

    describe("When earned bonus vesting data already created", () => {
      it("should revert with EarnedBonusVestingDataAlreadyExists", async () => {
        const { coindepoReserves, userBonusAmount } = await loadFixture(deployFixture);

        await coindepoReserves.createEarnBonusVestingData(user, userBonusAmount);

        await expect(coindepoReserves.createEarnBonusVestingData(user, userBonusAmount)).to.be.revertedWithCustomError(
          coindepoReserves,
          "EarnedBonusVestingDataAlreadyExists",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoReserves: CoindepoReserves;
    let userBonusAmount: bigint;
    let expectedEarnBonusVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      userBonusAmount = snapshot.userBonusAmount;
      expectedEarnBonusVestingData = createEarnBonusVestingData(
        userBonusAmount,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should be success", async () => {
      result = await coindepoReserves.createEarnBonusVestingData(user, userBonusAmount);
    });

    it("should be a earn bonus vesting data by user to expected", async () => {
      const actualEarnBonusVestingDataByUser = await coindepoReserves.getEarnBonusVestingDataByUser(user);
      expect(actualEarnBonusVestingDataByUser).to.eql(expectedEarnBonusVestingData);
    });

    it("should be a total lock amount increase on custody amount", async () => {
      const actualTotalLockAmount = await coindepoReserves.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(userBonusAmount);
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataCreated", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataCreated")
          .withArgs(user, expectedEarnBonusVestingData);
      });
    });
  });
});
