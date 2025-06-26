import { ethers } from "hardhat";
import { expect } from "chai";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { LZ_ENDPOINT, ZERO_ADDRESS, ZERO_BN } from "@test-utils";
import { CoinDepoToken } from "@contracts";
import { CoinDepoTokenConstructorArgs, deployToken } from "./CoinDepoToken.fixture.test";

describe("Method: burn: ", () => {
  const BURN_AMOUNT = parseEther("100");

  let ownerAccount: SignerWithAddress, notOwnerAccount: SignerWithAddress;
  let owner: string, notOwner: string;
  let constructorArgs: CoinDepoTokenConstructorArgs;

  before(async () => {
    [ownerAccount, notOwnerAccount] = await ethers.getSigners();
    [owner, notOwner] = [ownerAccount, notOwnerAccount].map((account) => account.address);
    constructorArgs = {
      name: "CoinDepoToken",
      symbol: "COINDEPO",
      lzEndpoint: LZ_ENDPOINT,
      owner,
      premintAmount: parseEther("1000000000"),
    };
  });

  async function deployFixture(): Promise<CoinDepoToken> {
    return await deployToken(constructorArgs);
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the owner of the contract", () => {
      it("should revert with OwnableUnauthorizedAccount", async () => {
        const token = await loadFixture(deployFixture);

        await expect(token.connect(notOwnerAccount).burn(BURN_AMOUNT))
          .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
          .withArgs(notOwner);
      });
    });
  });

  describe("When all parameters correct", () => {
    let token: CoinDepoToken;
    let result: ContractTransactionResponse;

    before(async () => {
      token = await loadFixture(deployFixture);
    });

    it("should be success", async () => {
      result = await token.connect(ownerAccount).burn(BURN_AMOUNT);
    });

    it("should change the balances of coindepo token correctly after burn", async () => {
      await expect(result).to.changeTokenBalances(token, [owner, ZERO_ADDRESS], [`-${BURN_AMOUNT}`, ZERO_BN]);
    });

    describe("Should emit events", () => {
      it("Events Transfer", async () => {
        await expect(result).to.emit(token, "Transfer").withArgs(owner, ZERO_ADDRESS, BURN_AMOUNT);
      });
    });
  });
});
