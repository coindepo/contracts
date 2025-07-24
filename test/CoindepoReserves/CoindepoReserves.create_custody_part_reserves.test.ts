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

describe("Method: createCustodyPartReserves: ", () => {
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

  async function deployFixture(): Promise<DeployReservesResult & { custodyReserveAmount: bigint }> {
    const deployResult = await deployCoinDepoReserves(adminAccount, constructorArgs);

    const CUSTODY_PART_RESERVE_AMOUNT = parseEther("100000000");

    return { custodyReserveAmount: CUSTODY_PART_RESERVE_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoReserves, custodyReserveAmount } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();

        await expect(
          coindepoReserves.connect(notAdminAccount).createCustodyPartReserves(custodyWallet, custodyReserveAmount),
        )
          .to.be.revertedWithCustomError(coindepoReserves, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoReserves, coinDepoToken, custodyReserveAmount } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoReserves.target, custodyReserveAmount);
        await coindepoReserves.createCustodyPartReserves(custodyWallet, custodyReserveAmount);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoReserves.start(nextDay);

        await expect(
          coindepoReserves.createCustodyPartReserves(custodyWallet, custodyReserveAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "AlreadyStarted");
      });
    });

    describe("When the beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coindepoReserves, custodyReserveAmount } = await loadFixture(deployFixture);

        await expect(
          coindepoReserves.createCustodyPartReserves(ZERO_ADDRESS, custodyReserveAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "InvalidAddress");
      });
    });

    describe("When the amount is zero address", () => {
      it("should revert with InvalidAmount", async () => {
        const { coindepoReserves } = await loadFixture(deployFixture);

        await expect(coindepoReserves.createCustodyPartReserves(custodyWallet, ZERO_BN)).to.be.revertedWithCustomError(
          coindepoReserves,
          "InvalidAmount",
        );
      });
    });

    describe("When already created", () => {
      it("should revert with CustodyPartAlreadyExists", async () => {
        const { coindepoReserves, custodyReserveAmount } = await loadFixture(deployFixture);

        await coindepoReserves.createCustodyPartReserves(custodyWallet, custodyReserveAmount);

        await expect(
          coindepoReserves.createCustodyPartReserves(custodyWallet, custodyReserveAmount),
        ).to.be.revertedWithCustomError(coindepoReserves, "CustodyPartAlreadyExists");
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoReserves: CoindepoReserves;
    let custodyReserveAmount: bigint;
    let expectedCustodyPart: ICoindepoReserves.CustodyPartStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoReserves = snapshot.coindepoReserves;
      custodyReserveAmount = snapshot.custodyReserveAmount;
      expectedCustodyPart = createCustodyPart(
        custodyWallet,
        custodyReserveAmount,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should be success", async () => {
      result = await coindepoReserves.createCustodyPartReserves(custodyWallet, custodyReserveAmount);
    });

    it("should be a custody part to expected", async () => {
      const actualCustodyPart = await coindepoReserves.getCustodyPartReserves();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a total lock amount increase on custody reserve amount", async () => {
      const actualTotalLockAmount = await coindepoReserves.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(custodyReserveAmount);
    });

    describe("Should emit events", () => {
      it("Events CustodyPartReservesCreated", async () => {
        await expect(result).to.emit(coindepoReserves, "CustodyPartReservesCreated").withArgs(expectedCustodyPart);
      });
    });
  });
});
