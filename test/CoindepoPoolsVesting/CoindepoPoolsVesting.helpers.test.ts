import { ICoindepoPoolsVesting } from "@contracts";
import { ONE_MONTH, ZERO_BN } from "@test-utils";

export function createExpectedPool(
  poolParams: ICoindepoPoolsVesting.PoolParamsStruct,
): ICoindepoPoolsVesting.PoolStructOutput {
  const amount = BigInt(poolParams.amount);
  const initialUnlockAmount = (amount * BigInt(poolParams.initialUnlockX18)) / BigInt(1e18);
  const vesting = BigInt(ONE_MONTH) * BigInt(poolParams.vesting);
  const monthlyUnlock = ((amount - initialUnlockAmount) * BigInt(ONE_MONTH)) / vesting;

  return [
    poolParams.beneficiary as string,
    BigInt(poolParams.amount),
    initialUnlockAmount,
    BigInt(poolParams.initialUnlockDelay),
    BigInt(ONE_MONTH) * BigInt(poolParams.vesting),
    monthlyUnlock,
    ZERO_BN,
  ] as ICoindepoPoolsVesting.PoolStructOutput;
}
