import { expect } from "chai";
import { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { CoindepoPoolsVesting, CoindepoPoolsVesting__factory, CoinDepoToken } from "@contracts";
import { ZERO_ADDRESS } from "@test-utils";
import { CoinDepoPoolsVestingConstructorArgs, deployDependencies } from "./CoindepoPoolsVesting.fixture.test";

describe("Method: constructor: ", () => {
  let adminAccount: SignerWithAddress;
  let admin: string;
  let coinDepoPoolsVestingFactory: CoindepoPoolsVesting__factory;
  let constructorArgs: CoinDepoPoolsVestingConstructorArgs;

  before(async () => {
    [adminAccount] = await ethers.getSigners();
    admin = adminAccount.address;
    coinDepoPoolsVestingFactory = await ethers.getContractFactory("CoindepoPoolsVesting");
    constructorArgs = {
      admin,
      coinDepoToken: null,
    };
  });

  async function deployFixture(): Promise<CoinDepoToken> {
    return await deployDependencies(adminAccount);
  }

  describe("When one of parameters is incorrect", () => {
    describe("When admin address eq zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        await expect(coinDepoPoolsVestingFactory.deploy(ZERO_ADDRESS, coinDepoToken.target))
          .to.be.revertedWithCustomError(coinDepoPoolsVestingFactory, "InvalidAddress")
          .withArgs();
      });
    });

    describe("When coinDepo token contract address eq zero address", () => {
      it("should revert with InvalidAddress", async () => {
        await expect(coinDepoPoolsVestingFactory.deploy(admin, ZERO_ADDRESS))
          .to.be.revertedWithCustomError(coinDepoPoolsVestingFactory, "InvalidAddress")
          .withArgs();
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoToken: CoinDepoToken;
    let coinDepoPoolsVesting: CoindepoPoolsVesting;

    before(async () => {
      coinDepoToken = await loadFixture(deployFixture);
      coinDepoPoolsVesting = await coinDepoPoolsVestingFactory.deploy(constructorArgs.admin, coinDepoToken.target);
    });

    it("should admin be equal to expected", async () => {
      const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();
      expect(await coinDepoPoolsVesting.hasRole(ADMIN_ROLE, admin)).to.equal(true);
    });

    it("should coinDepo token be equal to expected", async () => {
      expect(await coinDepoPoolsVesting.coinDepoToken()).to.equal(coinDepoToken.target);
    });
  });
});
