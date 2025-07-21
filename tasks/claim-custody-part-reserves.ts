import assert from "assert";
import { CoindepoReserves__factory } from "@contracts";
import { task } from "hardhat/config";

task("claim-custody-part-reserves", "Claim custody part reserves from Reserves contract")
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

      const availableCustodyReservesClaimAmount = await coindepoReserves.getAvailableCustodyPartReservesClaimAmount();
      console.log("Available custody reserves claim amount: ", ethers.formatEther(availableCustodyReservesClaimAmount));

      if (availableCustodyReservesClaimAmount > 0) {
        const tx = await coindepoReserves.claimCustodyPartReserves();
        await tx.wait();
      } else {
        console.log("Nothing to claim");
      }

      const custodyPart = await coindepoReserves.getCustodyPartReserves();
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
