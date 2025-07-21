import assert from "assert";
import { ethers } from "hardhat";
import { isAddress } from "ethers";
import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";
import { CoindepoPoolsVesting__factory, CoinDepoToken__factory } from "@contracts";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_POOLS_VESTING } = DEPLOY;

  const CONTRACT_NAME = "CoindepoPoolsVesting";

  const ADMIN = COINDEPO_POOLS_VESTING.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_POOLS_VESTING.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  const vestingAddress = await deploy(CONTRACT_NAME, {
    from: deployer,
    args: [ADMIN, COINDEPO_TOKEN],
    log: true,
    autoMine: true,
  }).then((res) => res.address);

  const coindepoPoolsVesting = CoindepoPoolsVesting__factory.connect(vestingAddress, await ethers.getSigner(deployer));
  const tokenContract = CoinDepoToken__factory.connect(COINDEPO_TOKEN, await ethers.getSigner(deployer));
  const deployerBalance = await tokenContract.balanceOf(deployer);
  const totalLockedAmount = COINDEPO_POOLS_VESTING.POOLS.reduce((acc, pool) => acc + BigInt(pool.AMOUNT), 0n);

  assert(
    deployerBalance >= totalLockedAmount,
    `deployerBalance:${deployerBalance} < totalReserves:${totalLockedAmount}`,
  );

  const pools = COINDEPO_POOLS_VESTING.POOLS.map((pool, i) => {
    assert(pool.POOL_NAME.trim() !== "", `POOL_NAME is empty at index ${i}`);
    assert(isAddress(pool.BENEFICIARY) && pool.BENEFICIARY != ethers.ZeroAddress, `Invalid BENEFICIARY at index ${i}`);
    assert(BigInt(pool.AMOUNT) > 0n, `AMOUNT must be positive at index ${i}`);
    const initialUnlock = BigInt(pool.INITIAL_UNLOCK_X18);
    assert(initialUnlock > 0n && initialUnlock <= BigInt(1e18), `INITIAL_UNLOCK_X18 out of range at index ${i}`);

    return {
      poolName: ethers.encodeBytes32String(pool.POOL_NAME),
      beneficiary: pool.BENEFICIARY,
      amount: pool.AMOUNT,
      initialUnlockX18: pool.INITIAL_UNLOCK_X18,
      initialUnlockDelay: pool.INITIAL_UNLOCK_DELAY,
      vesting: pool.VESTING,
    };
  });

  console.log("Creating", pools.length, "vesting pools...");
  await coindepoPoolsVesting.batchCreatePool(pools).then((res) => res.wait());
  console.log("Pools created.");

  console.log("Approving tokens for vesting contract...");
  await tokenContract.approve(vestingAddress, totalLockedAmount).then((res) => res.wait());
  console.log("Approved.");

  console.log("Starting vesting schedule at: ", new Date(COINDEPO_POOLS_VESTING.START_TIMESTAMP * 1000));
  await coindepoPoolsVesting.start(COINDEPO_POOLS_VESTING.START_TIMESTAMP).then((res) => res.wait());
  console.log("Vesting started.");
};

migrate.id = "deploy_pools_vesting";
migrate.tags = ["pools_vesting"];
export default migrate;
