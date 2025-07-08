declare module "config" {
  export const INFURA_KEY: string;
  export const DEPLOYER_KEY: string;
  export const OPERATOR_KEY: string;
  export const GAS_PRICE: number | string;
  export const LOGGING: boolean;

  export interface Deploy {
    readonly COINDEPO_TOKEN: {
      readonly NAME: string;
      readonly SYMBOL: string;
      readonly LZ_ENDPOINT: null | string;
      readonly OWNER: null | string;
      readonly PREMINT_AMOUNT: string | bigint;
    };
    readonly COINDEPO_POOLS_VESTING: {
      readonly ADMIN: null | string;
      readonly COINDEPO_TOKEN: null | string;
    };
  }

  export const DEPLOY: Deploy;
  export const SCRIPTS: Record<string, never>;

  export const EXPLORER_API_KEY: {
    readonly ETHERSCAN: string;
  };

  export const FORK: {
    readonly ENABLED: boolean;
    readonly PROVIDER_URI: string;
  };

  export const GAS_REPORTER: {
    readonly ENABLED: boolean;
    readonly COINMARKETCAP_API_KEY: string;
    readonly CURRENCY: string;
    readonly TOKEN: string;
    readonly GAS_PRICE_API: string;
  };

  export const DOCGEN: {
    readonly OUT_DIR: string;
    readonly CLEAR: boolean;
    readonly RUN_ON_COMPILE: boolean;
  };
}
