import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoSaleDistribution, ICoindepoSaleDistribution } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_ADDRESS, ZERO_BN } from "@test-utils";
import {
  CoinDepoSaleDistributionConstructorArgs,
  deployCoinDepoSaleDistribution,
  DeploySaleDistributionResult,
} from "./CoindepoSaleDistribution.fixture.test";
import { createVestingData } from "./CoindepoSaleDistribution.helpers";

describe("Method: createVestingData: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, userAccount: SignerWithAddress;
  let admin: string, notAdmin: string, user: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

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

  async function deployFixture(): Promise<DeploySaleDistributionResult & { userAmount: bigint }> {
    const deployResult = await deployCoinDepoSaleDistribution(adminAccount, constructorArgs);

    const USER_AMOUNT = parseEther("1000");

    return { userAmount: USER_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoSaleDistribution, userAmount } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoSaleDistribution.ADMIN_ROLE();

        await expect(coindepoSaleDistribution.connect(notAdminAccount).createVestingData(user, userAmount))
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoSaleDistribution, coinDepoToken, userAmount } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoSaleDistribution.target, userAmount);
        await coindepoSaleDistribution.createVestingData(user, userAmount);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoSaleDistribution.start(nextDay);

        await expect(coindepoSaleDistribution.createVestingData(user, userAmount)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "AlreadyStarted",
        );
      });
    });

    describe("When the beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coindepoSaleDistribution, userAmount } = await loadFixture(deployFixture);

        await expect(
          coindepoSaleDistribution.createVestingData(ZERO_ADDRESS, userAmount),
        ).to.be.revertedWithCustomError(coindepoSaleDistribution, "InvalidAddress");
      });
    });

    describe("When the amount is zero address", () => {
      it("should revert with InvalidAmount", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.createVestingData(user, ZERO_BN)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "InvalidAmount",
        );
      });
    });

    describe("When vesting data already created", () => {
      it("should revert with VestingDataAlreadyExists", async () => {
        const { coindepoSaleDistribution, userAmount } = await loadFixture(deployFixture);

        await coindepoSaleDistribution.createVestingData(user, userAmount);

        await expect(coindepoSaleDistribution.createVestingData(user, userAmount)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "VestingDataAlreadyExists",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let userAmount: bigint;
    let expectedVestingData: ICoindepoSaleDistribution.VestingDataStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      userAmount = snapshot.userAmount;
      expectedVestingData = createVestingData(
        userAmount,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.createVestingData(user, userAmount);
    });

    it("should be a vesting data by user to expected", async () => {
      const actualVestingDataByUser = await coindepoSaleDistribution.getVestingDataByUser(user);
      expect(actualVestingDataByUser).to.eql(expectedVestingData);
    });

    it("should be a total lock amount increase on custody amount", async () => {
      const actualTotalLockAmount = await coindepoSaleDistribution.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(userAmount);
    });

    describe("Should emit events", () => {
      it("Events VestingDataCreated", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingDataCreated")
          .withArgs(user, expectedVestingData);
      });
    });
  });
});
