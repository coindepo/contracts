import { expect } from "chai";
import { ethers } from "hardhat";
import { parseEther } from "ethers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { LZ_ENDPOINT, ZERO_ADDRESS } from "@test-utils";
import { CoinDepoToken, CoinDepoToken__factory } from "@contracts";
import { CoinDepoTokenConstructorArgs } from "./CoinDepoToken.fixture.test";

describe("Method: constructor: ", () => {
  let ownerAccount: SignerWithAddress;
  let owner: string;
  let tokenFactory: CoinDepoToken__factory;
  let tokenContract: CoinDepoToken;
  let constructorArgs: CoinDepoTokenConstructorArgs;

  before(async () => {
    [ownerAccount] = await ethers.getSigners();
    owner = ownerAccount.address;
    tokenFactory = await ethers.getContractFactory("CoinDepoToken");
    constructorArgs = {
      name: "CoinDepoToken",
      symbol: "COINDEPO",
      lzEndpoint: LZ_ENDPOINT,
      owner,
      premintAmount: parseEther("1000000000"),
    };
  });

  describe("When one of parameters is incorrect", () => {
    describe("When owner address is zero address", () => {
      it("should revert with InvalidAddress", async () => {
        await expect(
          tokenFactory.deploy(
            constructorArgs.name,
            constructorArgs.symbol,
            constructorArgs.lzEndpoint,
            ZERO_ADDRESS,
            constructorArgs.premintAmount,
          ),
        )
          .to.be.revertedWithCustomError(tokenFactory, "OwnableInvalidOwner")
          .withArgs(ZERO_ADDRESS);
      });
    });
  });

  describe("When all parameters correct", () => {
    before(async () => {
      tokenContract = await tokenFactory.deploy(
        constructorArgs.name,
        constructorArgs.symbol,
        constructorArgs.lzEndpoint,
        constructorArgs.owner,
        constructorArgs.premintAmount,
      );
    });

    it("should name be equal to expected", async () => {
      expect(await tokenContract.name()).to.equal(constructorArgs.name);
    });

    it("should symbol be equal to expected", async () => {
      expect(await tokenContract.symbol()).to.equal(constructorArgs.symbol);
    });

    it("should endpoint be equal to expected", async () => {
      expect(await tokenContract.endpoint()).to.equal(constructorArgs.lzEndpoint);
    });

    it("should decimal conversion rate be equal to one", async () => {
      const expectedDecimalConversionRate =
        10n ** ((await tokenContract.decimals()) - (await tokenContract.sharedDecimals()));
      expect(await tokenContract.decimalConversionRate()).to.equal(expectedDecimalConversionRate);
    });

    it("should owner be equal to expected", async () => {
      expect(await tokenContract.owner()).to.equal(constructorArgs.owner);
    });

    it("should owner balance be equal to premint amount", async () => {
      expect(await tokenContract.balanceOf(owner)).to.equal(constructorArgs.premintAmount);
    });
  });
});
