import assert from "assert";
import { ethers } from "hardhat";
import { isAddress } from "ethers";
import _ from "lodash";
import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";
import { CoindepoSaleDistribution__factory, CoinDepoToken__factory } from "@contracts";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_SALE_DISTRIBUTION } = DEPLOY;

  const CONTRACT_NAME = "CoindepoSaleDistribution";

  const ADMIN = COINDEPO_SALE_DISTRIBUTION.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_SALE_DISTRIBUTION.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  const saleDistributionAddress = await deploy(CONTRACT_NAME, {
    from: deployer,
    args: [
      ADMIN,
      COINDEPO_TOKEN,
      COINDEPO_SALE_DISTRIBUTION.PHASE_ONE_TOTAL_X18,
      COINDEPO_SALE_DISTRIBUTION.PHASE_ONE_DURATION,
      COINDEPO_SALE_DISTRIBUTION.PHASE_TWO_TOTAL_WINDOWS,
      COINDEPO_SALE_DISTRIBUTION.PHASE_TWO_WINDOW_X18,
    ],
    log: true,
    autoMine: true,
  }).then((res) => res.address);

  const coindepoSaleDistribution = CoindepoSaleDistribution__factory.connect(
    saleDistributionAddress,
    await ethers.getSigner(deployer),
  );
  const tokenContract = CoinDepoToken__factory.connect(COINDEPO_TOKEN, await ethers.getSigner(deployer));
  const deployerBalance = await tokenContract.balanceOf(deployer);
  const totalLockedAmount =
    BigInt(COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.AMOUNT) +
    COINDEPO_SALE_DISTRIBUTION.VESTING_DATA.reduce((acc, pool) => acc + BigInt(pool.AMOUNT), 0n);

  assert(
    deployerBalance >= totalLockedAmount,
    `deployerBalance:${deployerBalance} < totalReserves:${totalLockedAmount}`,
  );

  assert(
    isAddress(COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.BENEFICIARY) &&
      COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.BENEFICIARY != ethers.ZeroAddress &&
      BigInt(COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.AMOUNT) > 0n,
    `Invalid custody config ${JSON.stringify(COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART)}`,
  );

  console.log("Creating custody part...");
  await coindepoSaleDistribution
    .createCustodyPart(
      COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.BENEFICIARY,
      COINDEPO_SALE_DISTRIBUTION.CUSTODY_PART.AMOUNT,
    )
    .then((res) => res.wait());
  console.log("Custody part created.");

  console.log("Creating", COINDEPO_SALE_DISTRIBUTION.VESTING_DATA.length, "user vesting data...");
  for (const data of _.chunk(
    COINDEPO_SALE_DISTRIBUTION.VESTING_DATA,
    COINDEPO_SALE_DISTRIBUTION.VESTING_DATA_BATCH_SIZE,
  )) {
    const users: string[] = data.map((entry) => entry.USER);
    const amounts: bigint[] = data.map((entry) => BigInt(entry.AMOUNT));

    await coindepoSaleDistribution.batchCreateVestingData(users, amounts).then((res) => res.wait());
  }
  console.log("Vesting data created.");

  console.log("Approving tokens for sale distribution contract...");
  await tokenContract.approve(saleDistributionAddress, totalLockedAmount).then((res) => res.wait());
  console.log("Approved.");

  console.log("Starting vesting schedule at: ", new Date(COINDEPO_SALE_DISTRIBUTION.START_TIMESTAMP * 1000));
  await coindepoSaleDistribution.start(COINDEPO_SALE_DISTRIBUTION.START_TIMESTAMP).then((res) => res.wait());
  console.log("Vesting started.");
};

migrate.id = "deploy_sale_distribution";
migrate.tags = ["sale_distribution"];
export default migrate;
