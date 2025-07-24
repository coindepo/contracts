import { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { LZ_ENDPOINT } from "@test-utils";
import { Addressable, parseEther } from "ethers";
import { CoindepoSaleDistribution, CoinDepoToken } from "@contracts";

export interface CoinDepoSaleDistributionConstructorArgs {
  admin: string;
  coinDepoToken: null | Addressable;
  phaseOneTotalX18: bigint;
  phaseOneDuration: number;
  phaseTwoTotalWindows: bigint | number;
  phaseTwoWindowX18: bigint;
}

export interface DeploySaleDistributionResult {
  coinDepoToken: CoinDepoToken;
  coindepoSaleDistribution: CoindepoSaleDistribution;
}

export async function deployDependencies(deployer: SignerWithAddress): Promise<CoinDepoToken> {
  return await ethers
    .getContractFactory("CoinDepoToken")
    .then((f) =>
      f
        .connect(deployer)
        .deploy(
          "CoinDepo Token",
          "COINDEPO",
          LZ_ENDPOINT,
          deployer.address,
          parseEther("1000000000000000000000000000"),
        ),
    );
}

export async function deployCoinDepoSaleDistribution(
  deployer: SignerWithAddress,
  args: CoinDepoSaleDistributionConstructorArgs,
): Promise<DeploySaleDistributionResult> {
  const coinDepoToken = await deployDependencies(deployer);
  const coindepoSaleDistribution = await ethers
    .getContractFactory("CoindepoSaleDistribution")
    .then((f) =>
      f
        .connect(deployer)
        .deploy(
          args.admin,
          args.coinDepoToken || coinDepoToken.target,
          args.phaseOneTotalX18,
          args.phaseOneDuration,
          args.phaseTwoTotalWindows,
          args.phaseTwoWindowX18,
        ),
    );

  return { coinDepoToken, coindepoSaleDistribution };
}
