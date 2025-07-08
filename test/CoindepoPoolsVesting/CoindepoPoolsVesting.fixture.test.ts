import { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { LZ_ENDPOINT } from "@test-utils";
import { Addressable, parseEther } from "ethers";
import { CoindepoPoolsVesting, CoinDepoToken } from "@contracts";

export interface CoinDepoPoolsVestingConstructorArgs {
  admin: string;
  coinDepoToken: null | Addressable;
}

export interface DeployPoolsVestingResult {
  coinDepoToken: CoinDepoToken;
  coinDepoPoolsVesting: CoindepoPoolsVesting;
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

export async function deployCoinDepoPoolsVesting(
  deployer: SignerWithAddress,
  args: CoinDepoPoolsVestingConstructorArgs,
): Promise<DeployPoolsVestingResult> {
  const coinDepoToken = await deployDependencies(deployer);
  const coinDepoPoolsVesting = await ethers
    .getContractFactory("CoindepoPoolsVesting")
    .then((f) => f.connect(deployer).deploy(args.admin, args.coinDepoToken || coinDepoToken.target));

  return { coinDepoToken, coinDepoPoolsVesting };
}
