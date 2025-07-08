import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_POOLS_VESTING } = DEPLOY;

  const CONTRACT_NAME = "CoindepoPoolsVesting";

  const ADMIN = COINDEPO_POOLS_VESTING.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_POOLS_VESTING.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  await deploy(CONTRACT_NAME, {
    from: deployer,
    args: [ADMIN, COINDEPO_TOKEN],
    log: true,
    autoMine: true,
  });
};

migrate.id = "deploy_pools_vesting";
migrate.tags = ["pools_vesting"];
export default migrate;
