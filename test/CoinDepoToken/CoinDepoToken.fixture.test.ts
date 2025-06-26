import { ethers } from "hardhat";
import { CoinDepoToken } from "@contracts";

export interface CoinDepoTokenConstructorArgs {
  name: string;
  symbol: string;
  lzEndpoint: string;
  owner: string;
  premintAmount: string | bigint;
}

export async function deployToken(args: CoinDepoTokenConstructorArgs): Promise<CoinDepoToken> {
  const tokenFactory = await ethers.getContractFactory("CoinDepoToken");
  const tokenContract = await tokenFactory.deploy(
    args.name,
    args.symbol,
    args.lzEndpoint,
    args.owner,
    args.premintAmount,
  );

  return tokenContract;
}
