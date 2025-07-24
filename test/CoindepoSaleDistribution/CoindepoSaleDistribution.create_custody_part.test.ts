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
import { createCustodyPart } from "./CoindepoSaleDistribution.helpers";

describe("Method: createCustodyPart: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, custodyWalletAccount: SignerWithAddress;
  let admin: string, notAdmin: string, custodyWallet: string;
  let constructorArgs: CoinDepoSaleDistributionConstructorArgs;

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

  async function deployFixture(): Promise<DeploySaleDistributionResult & { custodyAmount: bigint }> {
    const deployResult = await deployCoinDepoSaleDistribution(adminAccount, constructorArgs);

    const CUSTODY_AMOUNT = parseEther("100000000");

    return { custodyAmount: CUSTODY_AMOUNT, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with AccessControlUnauthorizedAccount", async () => {
        const { coindepoSaleDistribution, custodyAmount } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coindepoSaleDistribution.ADMIN_ROLE();

        await expect(coindepoSaleDistribution.connect(notAdminAccount).createCustodyPart(custodyWallet, custodyAmount))
          .to.be.revertedWithCustomError(coindepoSaleDistribution, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coindepoSaleDistribution, coinDepoToken, custodyAmount } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coindepoSaleDistribution.target, custodyAmount);
        await coindepoSaleDistribution.createCustodyPart(custodyWallet, custodyAmount);
        const nextDay = (await time.latest()) + ONE_DAY;
        await coindepoSaleDistribution.start(nextDay);

        await expect(
          coindepoSaleDistribution.createCustodyPart(custodyWallet, custodyAmount),
        ).to.be.revertedWithCustomError(coindepoSaleDistribution, "AlreadyStarted");
      });
    });

    describe("When the beneficiary is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const { coindepoSaleDistribution, custodyAmount } = await loadFixture(deployFixture);

        await expect(
          coindepoSaleDistribution.createCustodyPart(ZERO_ADDRESS, custodyAmount),
        ).to.be.revertedWithCustomError(coindepoSaleDistribution, "InvalidAddress");
      });
    });

    describe("When the amount is zero address", () => {
      it("should revert with InvalidAmount", async () => {
        const { coindepoSaleDistribution } = await loadFixture(deployFixture);

        await expect(coindepoSaleDistribution.createCustodyPart(custodyWallet, ZERO_BN)).to.be.revertedWithCustomError(
          coindepoSaleDistribution,
          "InvalidAmount",
        );
      });
    });

    describe("When already created", () => {
      it("should revert with CustodyPartAlreadyExists", async () => {
        const { coindepoSaleDistribution, custodyAmount } = await loadFixture(deployFixture);

        await coindepoSaleDistribution.createCustodyPart(custodyWallet, custodyAmount);

        await expect(
          coindepoSaleDistribution.createCustodyPart(custodyWallet, custodyAmount),
        ).to.be.revertedWithCustomError(coindepoSaleDistribution, "CustodyPartAlreadyExists");
      });
    });
  });

  describe("When all parameters correct", () => {
    let coindepoSaleDistribution: CoindepoSaleDistribution;
    let custodyAmount: bigint;
    let expectedCustodyPart: ICoindepoSaleDistribution.CustodyPartStructOutput;

    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coindepoSaleDistribution = snapshot.coindepoSaleDistribution;
      custodyAmount = snapshot.custodyAmount;
      expectedCustodyPart = createCustodyPart(
        custodyWallet,
        custodyAmount,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should be success", async () => {
      result = await coindepoSaleDistribution.createCustodyPart(custodyWallet, custodyAmount);
    });

    it("should be a custody part to expected", async () => {
      const actualCustodyPart = await coindepoSaleDistribution.getCustodyPart();
      expect(actualCustodyPart).to.eql(expectedCustodyPart);
    });

    it("should be a total lock amount increase on custody amount", async () => {
      const actualTotalLockAmount = await coindepoSaleDistribution.totalLockAmount();
      expect(actualTotalLockAmount).to.equal(custodyAmount);
    });

    describe("Should emit events", () => {
      it("Events CustodyPartCreated", async () => {
        await expect(result).to.emit(coindepoSaleDistribution, "CustodyPartCreated").withArgs(expectedCustodyPart);
      });
    });
  });
});
