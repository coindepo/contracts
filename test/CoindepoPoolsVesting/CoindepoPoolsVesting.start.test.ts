import { expect } from "chai";
import { ethers } from "hardhat";
import { ContractTransactionResponse, parseEther } from "ethers";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  CoinDepoPoolsVestingConstructorArgs,
  DeployPoolsVestingResult,
  deployCoinDepoPoolsVesting,
} from "./CoindepoPoolsVesting.fixture.test";
import { CoindepoPoolsVesting, CoinDepoToken, ICoindepoPoolsVesting } from "@contracts";
import { ONE_DAY } from "@test-utils";

describe("Method: start: ", () => {
  let adminAccount: SignerWithAddress, notAdminAccount: SignerWithAddress, beneficiaryAccount: SignerWithAddress;
  let admin: string, notAdmin: string, beneficiary: string;
  let constructorArgs: CoinDepoPoolsVestingConstructorArgs;

  before(async () => {
    [adminAccount, notAdminAccount, beneficiaryAccount] = await ethers.getSigners();
    [admin, notAdmin, beneficiary] = [adminAccount, notAdminAccount, beneficiaryAccount].map(
      (account) => account.address,
    );
    constructorArgs = {
      admin,
      coinDepoToken: null,
    };
  });

  async function deployFixture(): Promise<
    DeployPoolsVestingResult & { defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct; startTimestamp: number }
  > {
    const deployResult = await deployCoinDepoPoolsVesting(adminAccount, constructorArgs);

    const DEFAULT_POOL_PARAMS: ICoindepoPoolsVesting.PoolParamsStruct = {
      poolName: ethers.encodeBytes32String("Team"),
      beneficiary,
      amount: parseEther("120000000"),
      initialUnlockX18: parseEther("0.05"), // 5%
      initialUnlockDelay: ONE_DAY * 365,
      vesting: 19,
    };

    const START_TIMESTAMP = (await time.latest()) + ONE_DAY;

    return { defaultPoolParams: DEFAULT_POOL_PARAMS, startTimestamp: START_TIMESTAMP, ...deployResult };
  }

  describe("When one of parameters is incorrect", () => {
    describe("When the caller is not the admin of the contract", () => {
      it("should revert with OwnableUnauthorizedAccount", async () => {
        const { coinDepoPoolsVesting, startTimestamp } = await loadFixture(deployFixture);

        const ADMIN_ROLE = await coinDepoPoolsVesting.ADMIN_ROLE();

        await expect(coinDepoPoolsVesting.connect(notAdminAccount).start(startTimestamp))
          .to.be.revertedWithCustomError(coinDepoPoolsVesting, "AccessControlUnauthorizedAccount")
          .withArgs(notAdmin, ADMIN_ROLE);
      });
    });

    describe("When the vesting has already started", () => {
      it("should revert with AlreadyStarted", async () => {
        const { coinDepoPoolsVesting, coinDepoToken, defaultPoolParams, startTimestamp } =
          await loadFixture(deployFixture);

        await coinDepoToken.approve(coinDepoPoolsVesting.target, defaultPoolParams.amount);
        await coinDepoPoolsVesting.createPool(defaultPoolParams);
        await coinDepoPoolsVesting.start(startTimestamp);
        await time.increase(ONE_DAY);

        await expect(coinDepoPoolsVesting.start(startTimestamp)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "AlreadyStarted",
        );
      });
    });

    describe("When there are no pools created", () => {
      it("should revert with NoPools", async () => {
        const { coinDepoPoolsVesting, startTimestamp } = await loadFixture(deployFixture);

        await expect(coinDepoPoolsVesting.start(startTimestamp)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "NoPools",
        );
      });
    });

    describe("When start timestamp is less than current timestamp", () => {
      it("should revert with InvalidStartTimestamp", async () => {
        const { coinDepoPoolsVesting, coinDepoToken, defaultPoolParams } = await loadFixture(deployFixture);

        await coinDepoToken.approve(coinDepoPoolsVesting.target, defaultPoolParams.amount);
        await coinDepoPoolsVesting.createPool(defaultPoolParams);

        const INVALID_TIMESTAMP = (await time.latest()) - ONE_DAY;

        await expect(coinDepoPoolsVesting.start(INVALID_TIMESTAMP)).to.be.revertedWithCustomError(
          coinDepoPoolsVesting,
          "InvalidStartTimestamp",
        );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoPoolsVesting: CoindepoPoolsVesting;
    let coinDepoToken: CoinDepoToken;
    let defaultPoolParams: ICoindepoPoolsVesting.PoolParamsStruct;
    let startTimestamp: number;
    let result: ContractTransactionResponse;

    before(async () => {
      const snapshot = await loadFixture(deployFixture);
      coinDepoPoolsVesting = snapshot.coinDepoPoolsVesting;
      coinDepoToken = snapshot.coinDepoToken;
      defaultPoolParams = snapshot.defaultPoolParams;
      startTimestamp = snapshot.startTimestamp;

      await coinDepoPoolsVesting.createPool(defaultPoolParams);
      await coinDepoToken.approve(coinDepoPoolsVesting.target, defaultPoolParams.amount);
    });

    it("should be success", async () => {
      result = await coinDepoPoolsVesting.start(startTimestamp);
    });

    it("should be a start status equal to expected", async () => {
      const actualStartStatus = await coinDepoPoolsVesting.started();
      expect(actualStartStatus).to.equal(true);
    });

    it("should be a start time equal to expected", async () => {
      const actualStartedAt = await coinDepoPoolsVesting.startedAt();
      expect(actualStartedAt).to.equal(startTimestamp);
    });

    it("should change the balances of coindepo token correctly", async () => {
      await expect(result).to.changeTokenBalances(
        coinDepoToken,
        [admin, coinDepoPoolsVesting.target],
        [`-${defaultPoolParams.amount}`, defaultPoolParams.amount],
      );
    });

    describe("Should emit events", () => {
      it("Events VestingStarted", async () => {
        await expect(result)
          .to.emit(coinDepoPoolsVesting, "VestingStarted")
          .withArgs(defaultPoolParams.amount, startTimestamp);
      });
    });
  });
});
