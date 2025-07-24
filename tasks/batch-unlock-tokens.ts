import assert from "assert";
import { task } from "hardhat/config";
import { CoindepoPoolsVesting__factory } from "@contracts";

task("batch-unlock-tokens", "Batch unlock tokens from pool in CoindepoPoolsVesting contract")
  .addParam("contract", "Address of CoindepoPoolsVesting contract")
  .addParam("names", "Names of Pools")
  .setAction(
    async (
      taskArgs: {
        contract: string;
        names: string;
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

      const poolNames = taskArgs.names.split(",");
      poolNames.forEach((name, i) => {
        assert(
          ethers.isBytesLike(name) && taskArgs.contract != ethers.ZeroHash,
          `Pool name at index ${i} is not valid bytes32 hex: ${name}`,
        );
      });

      const availableUnlockAmounts = await coindepoPoolsVestingContract.getAvailableUnlockAmounts(poolNames);
      availableUnlockAmounts.forEach((amount, i) => {
        console.log(
          `Available amount in ${ethers.decodeBytes32String(poolNames[i])} pool:`,
          ethers.formatEther(amount),
        );
      });

      const nonZeroPoolNames = poolNames.filter((_, i) => availableUnlockAmounts[i] > 0n);

      if (nonZeroPoolNames.length > 0) {
        const tx = await coindepoPoolsVestingContract.batchUnlockTokens(nonZeroPoolNames);
        await tx.wait();
      } else {
        console.log("Nothing to unlock in pools");
      }

      for (const name of poolNames) {
        const pool = await coindepoPoolsVestingContract.getPool(name);
        console.log(`Pool state for ${ethers.decodeBytes32String(name)}:`);
        console.log(`  Beneficiary:          ${pool[0]}`);
        console.log(`  Amount:               ${ethers.formatEther(pool[1])}`);
        console.log(`  Initial unlock:       ${ethers.formatEther(pool[2])}`);
        console.log(`  Initial delay in sec: ${pool[3].toString()}`);
        console.log(`  Total vesting periods in sec:  ${pool[4].toString()}`);
        console.log(`  Monthly unlock:     ${ethers.formatEther(pool[5])}`);
        console.log(`  Withdrawn:          ${ethers.formatEther(pool[6])}`);
        console.log("");
      }
    },
  );
