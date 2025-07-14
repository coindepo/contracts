import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy, get } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_SALE_DISTRIBUTION } = DEPLOY;

  const CONTRACT_NAME = "CoindepoSaleDistribution";

  const ADMIN = COINDEPO_SALE_DISTRIBUTION.ADMIN || deployer;
  const COINDEPO_TOKEN = COINDEPO_SALE_DISTRIBUTION.COINDEPO_TOKEN || (await get("CoinDepoToken")).address;

  await deploy(CONTRACT_NAME, {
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
  });
};

migrate.id = "deploy_sale_distribution";
migrate.tags = ["sale_distribution"];
export default migrate;
