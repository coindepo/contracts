import assert from "assert";
import { CoindepoReserves__factory } from "@contracts";
import { task } from "hardhat/config";

task("claim-custody-part-earned-bonuses", "Claim custody part earned bonuses from Reserves contract")
  .addParam("contract", "Address of CoindepoReserves contract")
  .setAction(
    async (
      taskArgs: {
        contract: string;
      },
      { ethers, getNamedAccounts },
    ) => {
      const { deployer } = await getNamedAccounts();

      assert(
        ethers.isAddress(taskArgs.contract) && taskArgs.contract != ethers.ZeroAddress,
        `Invalid contract address :${taskArgs.contract}`,
      );

      const coindepoReserves = CoindepoReserves__factory.connect(taskArgs.contract, await ethers.getSigner(deployer));

      const availableCustodyEarnedBonusClaimAmount =
        await coindepoReserves.getAvailableCustodyPartEarnedBonusesClaimAmount();
      console.log(
        "Available custody earned bonus claim amount: ",
        ethers.formatEther(availableCustodyEarnedBonusClaimAmount),
      );

      if (availableCustodyEarnedBonusClaimAmount > 0) {
        const tx = await coindepoReserves.claimCustodyPartEarnedBonuses();
        await tx.wait();
      } else {
        console.log("Nothing to claim");
      }

      const custodyPart = await coindepoReserves.getCustodyPartEarnedBonuses();
      console.log("Actual custody part state: ");
      console.log(`  Beneficiary:          ${custodyPart[0]}`);
      console.log(`  Amount:               ${ethers.formatEther(custodyPart[1])}`);
      console.log(`  Phase one total amount: ${ethers.formatEther(custodyPart[2])}`);
      console.log(`  Phase one daily amount: ${ethers.formatEther(custodyPart[3])}`);
      console.log(`  Phase two window amount:  ${ethers.formatEther(custodyPart[4])}`);
      console.log(`  Count of windows in phase:     ${(custodyPart[1] - custodyPart[2]) / custodyPart[4]}`);
      console.log(`  Withdrawn:          ${ethers.formatEther(custodyPart[5])}`);
    },
  );
