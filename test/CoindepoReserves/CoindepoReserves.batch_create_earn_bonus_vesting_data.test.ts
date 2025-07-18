import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { CoindepoReserves, ICoindepoReserves } from "@contracts";
import { ONE_DAY, ONE_MONTH, ZERO_BN } from "@test-utils";
import {
  CoinDepoReservesConstructorArgs,
  deployCoinDepoReserves,
  DeployReservesResult,
} from "./CoindepoReserves.fixture.test";
import { createEarnBonusVestingData } from "./CoindepoReserves.helpers.test";

describe("Method: batchCreateVestingData: ", () => {
  let adminAccount: SignerWithAddress,
    notAdminAccount: SignerWithAddress,
    userOneAccount: SignerWithAddress,
    userTwoAccount: SignerWithAddress,
    userThreeAccount: SignerWithAddress;
  let admin: string, notAdmin: string, userOne: string, userTwo: string, userThree: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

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

  async function deployFixture(): Promise<DeployReservesResult & { users: string[]; amounts: bigint[] }> {
    const deployResult = await deployCoinDepoReserves(adminAccount, constructorArgs);
    const USERS = [userOne, userTwo, userThree];
    const USER_BONUS_AMOUNTS = [parseEther("1000"), parseEther("2000"), parseEther("3000")];

    return { users: USERS, amounts: USER_BONUS_AMOUNTS, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoReserves, users, amounts } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(coindepoReserves.connect(notAdminAccount).batchCreateEarnBonusVestingData(users, amounts))
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoReserves, coinDepoToken, users, amounts } = await loadFixture(deployFixture);

        await coinDepoToken.approve(
          coindepoReserves.target,
          amounts.reduce((acc, value) => acc + value, ZERO_BN),
        );
        await coindepoReserves.batchCreateEarnBonusVestingData(users, amounts);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoReserves.start(nextDay);

        await expect(coindepoReserves.batchCreateEarnBonusVestingData(users, amounts)).to.be.revertedWithCustomError(
          coindepoReserves,
          "AlreadyStarted",
        );
      });
    });

    describe("When input arrays not equal in length", () => {
      it("should revert with InvalidBatchInput", async () => {
        const { coindepoReserves, users, amounts } = await loadFixture(deployFixture);

        await expect(
          coindepoReserves.batchCreateEarnBonusVestingData(users, amounts.slice(0, 2)),
        ).to.be.revertedWithCustomError(coindepoReserves, "InvalidBatchInput");
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoReserves: CoindepoReserves;
    let users: string[];
    let amounts: bigint[];
    let totalAmount: bigint;
    let expectedEarnBonusVestingData: ICoindepoReserves.EarnedBonusVestingDataStructOutput[];

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      users = snapshot.users;
      amounts = snapshot.amounts;
      totalAmount = amounts.reduce((acc, value) => acc + value, ZERO_BN);
      expectedEarnBonusVestingData = amounts.map((value) =>
        createEarnBonusVestingData(
          value,
          constructorArgs.phaseOneTotalX18,
          constructorArgs.phaseOneDuration,
          constructorArgs.phaseTwoWindowX18,
        ),
      );
    });

    it("should be success", async () => {
      result = await coindepoReserves.batchCreateEarnBonusVestingData(users, amounts);
    });

    it("should be a vesting data by users to expected", async () => {
      for (let i = 0; i < users.length; i++) {
        const actualVestingData = await coindepoReserves.getEarnBonusVestingDataByUser(users[i]);
        expect(actualVestingData).to.eql(expectedEarnBonusVestingData[i]);
      }
    });

    it("should be a total lock amount increase on custody amount", async () => {
      const actualTotalLockAmount = await coindepoReserves.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(totalAmount);
    });

    describe("Should emit events", () => {
      it("Events EarnedBonusVestingDataCreated", async () => {
        await expect(result)
          .to.emit(coindepoReserves, "EarnedBonusVestingDataCreated")
          .withArgs(users[0], expectedEarnBonusVestingData[0])
          .to.emit(coindepoReserves, "EarnedBonusVestingDataCreated")
          .withArgs(users[1], expectedEarnBonusVestingData[1])
          .to.emit(coindepoReserves, "EarnedBonusVestingDataCreated")
          .withArgs(users[2], expectedEarnBonusVestingData[2]);
      });
    });
  });
});
