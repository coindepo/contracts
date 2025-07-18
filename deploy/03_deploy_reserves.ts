import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_RESERVES } = DEPLOY;

  const CONTRACT_NAME = "CoindepoReserves";

  const ADMIN = COINDEPO_RESERVES.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_RESERVES.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  await deploy(CONTRACT_NAME, {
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
  });
};

migrate.id = "deploy_reserves";
migrate.tags = ["reserves"];
export default migrate;
