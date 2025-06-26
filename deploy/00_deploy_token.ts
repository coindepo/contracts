import { DeployFunction } from "hardhat-deploy/types";
import { typedDeployments } from "@utils";
import { DEPLOY } from "config";

const migrate: DeployFunction = async ({ deployments: d, getNamedAccounts }) => {
  const { deploy } = typedDeployments(d);
  const { deployer } = await getNamedAccounts();
  const { COINDEPO_TOKEN } = DEPLOY;

  const CONTRACT_NAME = "CoinDepoToken";

  const LZ_ENDPOINT = COINDEPO_TOKEN.LZ_ENDPOINT || "0x1a44076050125825900e736c501f859c50fE728c";
  const OWNER = COINDEPO_TOKEN.OWNER || deployer;

  if (BigInt(COINDEPO_TOKEN.PREMINT_AMOUNT) === 0n) throw new Error("PREMINT_AMOUNT must be non-zero");

  await deploy(CONTRACT_NAME, {
    from: deployer,
    args: [COINDEPO_TOKEN.NAME, COINDEPO_TOKEN.SYMBOL, LZ_ENDPOINT, OWNER, COINDEPO_TOKEN.PREMINT_AMOUNT],
    log: true,
    autoMine: true,
  });
};

migrate.id = "deploy_token";
migrate.tags = ["token"];
export default migrate;
