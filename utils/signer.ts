import { ethers } from "hardhat";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

export async function getSignersWithAddresses(): Promise<[HardhatEthersSigner, string][]> {
  const signers = await ethers.getSigners();
  return signers.map((signer) => [signer, signer.address] as const);
}
