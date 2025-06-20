declare module "config" {
  export const INFURA_KEY: string;
  export const DEPLOYER_KEY: string;
  export const OPERATOR_KEY: string;
  export const GAS_PRICE: number | string;
  export const LOGGING: boolean;

  export const DEPLOY: Record<string, never>;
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
