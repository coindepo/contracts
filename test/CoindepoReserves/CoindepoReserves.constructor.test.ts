import { expect } from "chai";
import { ethers } from "hardhat";
import { parseEther } from "ethers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { CoindepoReserves, CoindepoReserves__factory, CoinDepoToken } from "@contracts";
import { ONE_MONTH, ZERO_ADDRESS, ZERO_BN } from "@test-utils";
import { CoinDepoReservesConstructorArgs, deployDependencies } from "./CoindepoReserves.fixture.test";

describe("Method: constructor: ", () => {
  let adminAccount: SignerWithAddress;
  let admin: string;
  let coindepoReservesFactory: CoindepoReserves__factory;
  let constructorArgs: CoinDepoReservesConstructorArgs;

  before(async () => {
    [adminAccount] = await ethers.getSigners();
    admin = adminAccount.address;
    coindepoReservesFactory = await ethers.getContractFactory("CoindepoReserves");
    constructorArgs = {
      admin,
      coinDepoToken: null,
      phaseOneTotalX18: parseEther("0.25"), // 25%
      phaseOneDuration: ONE_MONTH * 3, // 90 days
      phaseTwoTotalWindows: 20,
      phaseTwoWindowX18: parseEther("0.05"), // 5%
    };
  });

  async function deployFixture(): Promise<CoinDepoToken> {
    return await deployDependencies(adminAccount);
  }

  describe("When one of parameters is incorrect", () => {
    describe("When admin address eq zero address", () => {
      it("should revert with InvalidAddress", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS = {
          ...constructorArgs,
          admin: ZERO_ADDRESS,
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_ADMIN_ADDRESS.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidAddress")
          .withArgs();
      });
    });

    describe("When coinDepo token contract address eq zero address", () => {
      it("should revert with InvalidAddress", async () => {
        await expect(
          coindepoReservesFactory.deploy(
            admin,
            ZERO_ADDRESS,
            constructorArgs.phaseOneTotalX18,
            constructorArgs.phaseOneDuration,
            constructorArgs.phaseTwoTotalWindows,
            constructorArgs.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidAddress")
          .withArgs();
      });
    });

    describe("When phaseOneTotalX18 eq zero", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18 = {
          ...constructorArgs,
          phaseOneTotalX18: ZERO_BN,
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoWindowX18,
          );
      });
    });

    describe("When phaseOneTotalX18 gt 1e18", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18 = {
          ...constructorArgs,
          phaseOneTotalX18: parseEther("1.000000000000000001"),
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_TOTAL_X18.phaseTwoWindowX18,
          );
      });
    });

    describe("When phaseOneDuration gt zero", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION = {
          ...constructorArgs,
          phaseOneTotalX18: parseEther("1.000000000000000001"),
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_ONE_DURATION.phaseTwoWindowX18,
          );
      });
    });

    describe("When phaseTwoTotalWindows eq zero", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS = {
          ...constructorArgs,
          phaseTwoTotalWindows: ZERO_BN,
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_TOTAL_WINDOWS.phaseTwoWindowX18,
          );
      });
    });

    describe("When phaseTwoWindowX18 eq zero", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18 = {
          ...constructorArgs,
          phaseTwoWindowX18: ZERO_BN,
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoWindowX18,
          );
      });
    });

    describe("When phaseTwoWindowX18 gt 1e18", () => {
      it("should revert with InvalidPhasesConfiguration", async () => {
        const coinDepoToken = await loadFixture(deployFixture);

        const CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18 = {
          ...constructorArgs,
          phaseTwoWindowX18: parseEther("1.000000000000000001"),
        };

        await expect(
          coindepoReservesFactory.deploy(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.admin,
            coinDepoToken.target,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoWindowX18,
          ),
        )
          .to.be.revertedWithCustomError(coindepoReservesFactory, "InvalidPhasesConfiguration")
          .withArgs(
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneTotalX18,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseOneDuration,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoTotalWindows,
            CONSTRUCTOR_ARGS_WITH_INVALID_PHASE_TWO_WINDOW_X18.phaseTwoWindowX18,
          );
      });
    });
  });

  describe("When all parameters correct", () => {
    let coinDepoToken: CoinDepoToken;
    let coindepoReserves: CoindepoReserves;

    before(async () => {
      coinDepoToken = await loadFixture(deployFixture);
      coindepoReserves = await coindepoReservesFactory.deploy(
        constructorArgs.admin,
        coinDepoToken.target,
        constructorArgs.phaseOneTotalX18,
        constructorArgs.phaseOneDuration,
        constructorArgs.phaseTwoTotalWindows,
        constructorArgs.phaseTwoWindowX18,
      );
    });

    it("should admin be equal to expected", async () => {
      const ADMIN_ROLE = await coindepoReserves.ADMIN_ROLE();
      expect(await coindepoReserves.hasRole(ADMIN_ROLE, admin)).to.equal(true);
    });

    it("should coinDepo token be equal to expected", async () => {
      expect(await coindepoReserves.coinDepoToken()).to.equal(coinDepoToken.target);
    });

    it("should phaseOneTotalX18 be equal to expected", async () => {
      expect(await coindepoReserves.phaseOneTotalX18()).to.equal(constructorArgs.phaseOneTotalX18);
    });

    it("should phaseOneDuration be equal to expected", async () => {
      expect(await coindepoReserves.phaseOneDuration()).to.equal(constructorArgs.phaseOneDuration);
    });

    it("should phaseTwoDuration be equal to expected", async () => {
      expect(await coindepoReserves.phaseTwoDuration()).to.equal(
        BigInt(constructorArgs.phaseTwoTotalWindows) * BigInt(ONE_MONTH),
      );
    });

    it("should phaseTwoTotalWindows be equal to expected", async () => {
      expect(await coindepoReserves.phaseTwoTotalWindows()).to.equal(constructorArgs.phaseTwoTotalWindows);
    });

    it("should phaseTwoWindowX18 be equal to expected", async () => {
      expect(await coindepoReserves.phaseTwoWindowX18()).to.equal(constructorArgs.phaseTwoWindowX18);
    });
  });
});
