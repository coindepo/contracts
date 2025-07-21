import assert from "assert";
import { ethers } from "hardhat";
import { isAddress } from "ethers";
import _ from "lodash";
import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";
import { CoindepoReserves__factory, CoinDepoToken__factory } from "@contracts";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_RESERVES } = DEPLOY;

  const CONTRACT_NAME = "CoindepoReserves";

  const ADMIN = COINDEPO_RESERVES.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_RESERVES.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  const reservesAddress = await deploy(CONTRACT_NAME, {
    from: deployer,
    args: [
      ADMIN,
      COINDEPO_TOKEN,
      COINDEPO_RESERVES.PHASE_ONE_TOTAL_X18,
      COINDEPO_RESERVES.PHASE_ONE_DURATION,
      COINDEPO_RESERVES.PHASE_TWO_TOTAL_WINDOWS,
      COINDEPO_RESERVES.PHASE_TWO_WINDOW_X18,
    ],
    log: true,
    autoMine: true,
  }).then((res) => res.address);

  const coindepoReserves = CoindepoReserves__factory.connect(reservesAddress, await ethers.getSigner(deployer));
  const tokenContract = CoinDepoToken__factory.connect(COINDEPO_TOKEN, await ethers.getSigner(deployer));
  const deployerBalance = await tokenContract.balanceOf(deployer);
  const totalLockedAmount =
    BigInt(COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.AMOUNT) +
    BigInt(COINDEPO_RESERVES.CUSTODY_PART_RESERVES.AMOUNT) +
    COINDEPO_RESERVES.EARN_BONUS_VESTING_DATA.reduce((acc, pool) => acc + BigInt(pool.AMOUNT), 0n);

  assert(
    deployerBalance >= totalLockedAmount,
    `deployerBalance:${deployerBalance} < totalReserves:${totalLockedAmount}`,
  );

  assert(
    isAddress(COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.BENEFICIARY) &&
      COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.BENEFICIARY != ethers.ZeroAddress &&
      BigInt(COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.AMOUNT) > 0n,
    `Invalid custody earned bonus config ${JSON.stringify(COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES)}`,
  );

  console.log("Creating custody earned bonus part...");
  await coindepoReserves
    .createCustodyPartEarnedBonuses(
      COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.BENEFICIARY,
      COINDEPO_RESERVES.CUSTODY_PART_EARNED_BONUSES.AMOUNT,
    )
    .then((res) => res.wait());
  console.log("Custody custody earned bonus created.");

  assert(
    isAddress(COINDEPO_RESERVES.CUSTODY_PART_RESERVES.BENEFICIARY) &&
      COINDEPO_RESERVES.CUSTODY_PART_RESERVES.BENEFICIARY != ethers.ZeroAddress &&
      BigInt(COINDEPO_RESERVES.CUSTODY_PART_RESERVES.AMOUNT) > 0n,
    `Invalid custody reserve config ${JSON.stringify(COINDEPO_RESERVES.CUSTODY_PART_RESERVES)}`,
  );

  console.log("Creating custody reserve part...");
  await coindepoReserves
    .createCustodyPartReserves(
      COINDEPO_RESERVES.CUSTODY_PART_RESERVES.BENEFICIARY,
      COINDEPO_RESERVES.CUSTODY_PART_RESERVES.AMOUNT,
    )
    .then((res) => res.wait());
  console.log("Custody custody reserve created.");

  console.log("Creating", COINDEPO_RESERVES.EARN_BONUS_VESTING_DATA.length, "user vesting data...");
  for (const data of _.chunk(
    COINDEPO_RESERVES.EARN_BONUS_VESTING_DATA,
    COINDEPO_RESERVES.EARN_BONUS_VESTING_DATA_BATCH_SIZE,
  )) {
    const users: string[] = data.map((entry) => entry.USER);
    const amounts: bigint[] = data.map((entry) => BigInt(entry.AMOUNT));

    await coindepoReserves.batchCreateEarnBonusVestingData(users, amounts).then((res) => res.wait());
  }
  console.log("Vesting data created.");

  console.log("Approving tokens for sale distribution contract...");
  await tokenContract.approve(coindepoReserves, totalLockedAmount).then((res) => res.wait());
  console.log("Approved.");

  console.log("Starting vesting schedule at: ", new Date(COINDEPO_RESERVES.START_TIMESTAMP * 1000));
  await coindepoReserves.start(COINDEPO_RESERVES.START_TIMESTAMP).then((res) => res.wait());
  console.log("Vesting started.");
};

migrate.id = "deploy_reserves";
migrate.tags = ["reserves"];
export default migrate;
