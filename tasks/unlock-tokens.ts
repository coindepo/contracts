import assert from "assert";
import { CoindepoPoolsVesting__factory } from "@contracts";
import { task } from "hardhat/config";

task("unlock-tokens", "Unlock tokens from pool in CoindepoPoolsVesting contract")
  .addParam("contract", "Address of CoindepoPoolsVesting contract")
  .addParam("name", "Name of Pool")
  .setAction(
    async (
      taskArgs: {
        contract: string;
        name: string;
      },
      { ethers, getNamedAccounts },
    ) => {
      const { deployer } = await getNamedAccounts();

      assert(
        ethers.isAddress(taskArgs.contract) && taskArgs.contract != ethers.ZeroAddress,
        `Invalid contract address :${taskArgs.contract}`,
      );

      const coindepoPoolsVestingContract = CoindepoPoolsVesting__factory.connect(
        taskArgs.contract,
        await ethers.getSigner(deployer),
      );

      assert(
        ethers.isBytesLike(taskArgs.name) && taskArgs.contract != ethers.ZeroHash,
        "Pool name is not valid bytes32 hex",
      );

      const availableUnlockAmount = await coindepoPoolsVestingContract.getAvailableUnlockAmount(taskArgs.name);
      console.log(
        `Available amount in ${ethers.decodeBytes32String(taskArgs.name)} pool:`,
        ethers.formatEther(availableUnlockAmount),
      );

      if (availableUnlockAmount > 0) {
        const tx = await coindepoPoolsVestingContract.unlockTokens(taskArgs.name);
        await tx.wait();
      } else {
        console.log("Nothing to unlock in pool");
      }

      const pool = await coindepoPoolsVestingContract.getPool(taskArgs.name);
      console.log(`Pool state for ${ethers.decodeBytes32String(taskArgs.name)}:`);
      console.log(`  Beneficiary:          ${pool[0]}`);
      console.log(`  Amount:               ${ethers.formatEther(pool[1])}`);
      console.log(`  Initial unlock:       ${ethers.formatEther(pool[2])}`);
      console.log(`  Initial delay in sec: ${pool[3].toString()}`);
      console.log(`  Total vesting periods in sec:  ${pool[4].toString()}`);
      console.log(`  Monthly unlock:     ${ethers.formatEther(pool[5])}`);
      console.log(`  Withdrawn:          ${ethers.formatEther(pool[6])}`);
    },
  );
