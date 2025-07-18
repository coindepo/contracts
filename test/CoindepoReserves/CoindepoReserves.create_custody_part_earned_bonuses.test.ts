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
import { createCustodyPart } from "./CoindepoReserves.helpers.test";

describe("Method: createCustodyPartEarnedBonuses: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, custodyWalletAccount: SignerWithAddress;
  let admin: string, notAdmin: string, custodyWallet: string;
  let constructorArgs: CoinDepoReservesConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, custodyWalletAccount] = await ethers.getSigners();
    [admin, notAdmin, custodyWallet] = [adminAccount, notAdminAccount, custodyWalletAccount].map(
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

  async function deployFixture(): Promise<DeployReservesResult & { custodyEarnedAmount: bigint }> {
    const deployResult = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const CUSTODY_EARNED_AMOUNT = parseEther("100000000");

    return { custodyEarnedAmount: CUSTODY_EARNED_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoReserves, custodyEarnedAmount } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(
          coindepoReserves.connect(notAdminAccount).createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount),
        )
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoReserves, coinDepoToken, custodyEarnedAmount } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoReserves.target, custodyEarnedAmount);
        await coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoReserves.start(nextDay);

        await expect(
          coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "AlreadyStarted");
      });
    });

    describe("When the beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coindepoReserves, custodyEarnedAmount } = await loadFixture(deployFixture);

        await expect(
          coindepoReserves.createCustodyPartEarnedBonuses(ZERO_ADDRESS, custodyEarnedAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "InvalidAddress");
      });
    });

    describe("When the amount is zero address", () => {
      it("should revert with InvalidAmount", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(
          coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, ZERO_BN),
        ).to.be.revertedWithCustomError(coindepoReserves, "InvalidAmount");
      });
    });

    describe("When already created", () => {
      it("should revert with CustodyPartAlreadyExists", async () => {
        const { coindepoReserves, custodyEarnedAmount } = await loadFixture(deployFixture);

        await coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount);

        await expect(
          coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "CustodyPartAlreadyExists");
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoReserves: CoindepoReserves;
    let custodyEarnedAmount: bigint;
    let expectedCustodyPart: ICoindepoReserves.CustodyPartStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      custodyEarnedAmount = snapshot.custodyEarnedAmount;
      expectedCustodyPart = createCustodyPart(
        custodyWallet,
        custodyEarnedAmount,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should be success", async () => {
      result = await coindepoReserves.createCustodyPartEarnedBonuses(custodyWallet, custodyEarnedAmount);
    });

    it("should be a custody part to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a total lock amount increase on custody earned amount", async () => {
      const actualTotalLockAmount = await coindepoReserves.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(custodyEarnedAmount);
    });

    describe("Should emit events", () => {
      it("Events CustodyPartEarnedBonusesCreated", async () => {
        await expect(result).to.emit(coindepoReserves, "CustodyPartEarnedBonusesCreated").withArgs(expectedCustodyPart);
      });
    });
  });
});
