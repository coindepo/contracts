import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoSaleDistribution, ICoindepoSaleDistribution } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  CoinDepoSaleDistributionConstructorArgs,
  deployCoinDepoSaleDistribution,
  DeploySaleDistributionResult,
} from "./CoindepoSaleDistribution.fixture.test";
import { createVestingData } from "./CoindepoSaleDistribution.helpers";

describe("Method: batchCreateVestingData: ", () => {
  let adminAccount: SignerWithAddress,
    notAdminAccount: SignerWithAddress,
    userOneAccount: SignerWithAddress,
    userTwoAccount: SignerWithAddress,
    userThreeAccount: SignerWithAddress;
  let admin: string, notAdmin: string, userOne: string, userTwo: string, userThree: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, userOneAccount, userTwoAccount, userThreeAccount] = await ethers.getSigners();
    [admin, notAdmin, userOne, userTwo, userThree] = [
      adminAccount,
      notAdminAccount,
      userOneAccount,
      userTwoAccount,
      userThreeAccount,
    ].map((account) => account.address);
    constructorArgs = {
      admin,
      coinDepoToken: null,
      phaseOneTotalX18: parseEther("0.25"), // 25%
      phaseOneDuration: ONE_MONTH * 3, // 90 days
      phaseTwoTotalWindows: 20,
      phaseTwoWindowX18: parseEther("0.05"), // 5%
    };
  });

  async function deployFixture(): Promise<DeploySaleDistributionResult & { users: string[]; amounts: bigint[] }> {
    const deployResult = await deployCoinDepoSaleDistribution(adminAccount, constructorArgs);
    const USERS = [userOne, userTwo, userThree];
    const USER_AMOUNT = [parseEther("1000"), parseEther("2000"), parseEther("3000")];

    return { users: USERS, amounts: USER_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoSaleDistribution, users, amounts } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoSaleDistribution.ADMIN_ROLE();

        await expect(coindepoSaleDistribution.connect(notAdminAccount).batchCreateVestingData(users, amounts))
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoSaleDistribution, coinDepoToken, users, amounts } = await loadFixture(deployFixture);

        await coinDepoToken.approve(
          coindepoSaleDistribution.target,
          amounts.reduce((acc, value) => acc + value, ZERO_BN),
        );
        await coindepoSaleDistribution.batchCreateVestingData(users, amounts);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoSaleDistribution.start(nextDay);

        await expect(coindepoSaleDistribution.batchCreateVestingData(users, amounts)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "AlreadyStarted",
        );
      });
    });

    describe("When input arrays not equal in length", () => {
      it("should revert with InvalidBatchInput", async () => {
        const { coindepoSaleDistribution, users, amounts } = await loadFixture(deployFixture);

        await expect(
          coindepoSaleDistribution.batchCreateVestingData(users, amounts.slice(0, 2)),
        ).to.be.revertedWithCustomError(coindepoSaleDistribution, "InvalidBatchInput");
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let users: string[];
    let amounts: bigint[];
    let totalAmount: bigint;
    let expectedVestingsData: ICoindepoSaleDistribution.VestingDataStructOutput[];

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      users = snapshot.users;
      amounts = snapshot.amounts;
      totalAmount = amounts.reduce((acc, value) => acc + value, ZERO_BN);
      expectedVestingsData = amounts.map((value) =>
        createVestingData(
          value,
          constructorArgs.phaseOneTotalX18,
          constructorArgs.phaseOneDuration,
          constructorArgs.phaseTwoWindowX18,
        ),
      );
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.batchCreateVestingData(users, amounts);
    });

    it("should be a vesting data by users to expected", async () => {
      for (let i = 0; i < users.length; i++) {
        const actualVestingData = await coindepoSaleDistribution.getVestingDataByUser(users[i]);
        expect(actualVestingData).to.eql(expectedVestingsData[i]);
      }
    });

    it("should be a total lock amount increase on custody amount", async () => {
      const actualTotalLockAmount = await coindepoSaleDistribution.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(totalAmount);
    });

    describe("Should emit events", () => {
      it("Events VestingDataCreated", async () => {
        await expect(result)
          .to.emit(coindepoSaleDistribution, "VestingDataCreated")
          .withArgs(users[0], expectedVestingsData[0])
          .to.emit(coindepoSaleDistribution, "VestingDataCreated")
          .withArgs(users[1], expectedVestingsData[1])
          .to.emit(coindepoSaleDistribution, "VestingDataCreated")
          .withArgs(users[2], expectedVestingsData[2]);
      });
    });
  });
});
