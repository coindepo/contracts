import { ICoindepoSaleDistribution } from "@contracts";
import { ONE_DAY, ZERO_BN } from "@test-utils";

export function calculatePhasesAmount(
  amount: bigint,
  phaseOneTotalX18: bigint,
): { phaseOneTotalAmount: bigint; phaseTwoTotalAmount: bigint } {
  const phaseOneTotalAmount = (amount * phaseOneTotalX18) / BigInt(1e18);
  const phaseTwoTotalAmount = amount - phaseOneTotalAmount;
  return { phaseOneTotalAmount, phaseTwoTotalAmount };
}

function phasesData(
  amount: bigint,
  phaseOneTotalX18: bigint,
  phaseOneDuration: bigint | number,
  phaseTwoWindowX18: bigint,
): {
  phaseOneTotalAmount: bigint;
  phaseOneDaily: bigint;
  phaseTwoWindowAmount: bigint;
} {
  const { phaseOneTotalAmount, phaseTwoTotalAmount } = calculatePhasesAmount(amount, phaseOneTotalX18);
  const phaseOneDaily = (phaseOneTotalAmount * BigInt(ONE_DAY)) / BigInt(phaseOneDuration);
  const phaseTwoWindowAmount = (phaseTwoTotalAmount * phaseTwoWindowX18) / BigInt(1e18);

  return {
    phaseOneTotalAmount,
    phaseOneDaily,
    phaseTwoWindowAmount,
  };
}

export function createCustodyPart(
  beneficiary: string,
  amount: bigint,
  phaseOneTotalX18: bigint,
  phaseOneDuration: bigint | number,
  phaseTwoWindowX18: bigint,
): ICoindepoSaleDistribution.CustodyPartStructOutput {
  const { phaseOneTotalAmount, phaseOneDaily, phaseTwoWindowAmount } = phasesData(
    amount,
    phaseOneTotalX18,
    phaseOneDuration,
    phaseTwoWindowX18,
  );

  return [
    beneficiary,
    amount,
    phaseOneTotalAmount,
    phaseOneDaily,
    phaseTwoWindowAmount,
    ZERO_BN,
  ] as ICoindepoSaleDistribution.CustodyPartStructOutput;
}

export function createVestingData(
  amount: bigint,
  phaseOneTotalX18: bigint,
  phaseOneDuration: bigint | number,
  phaseTwoWindowX18: bigint,
): ICoindepoSaleDistribution.VestingDataStructOutput {
  const { phaseOneTotalAmount, phaseOneDaily, phaseTwoWindowAmount } = phasesData(
    amount,
    phaseOneTotalX18,
    phaseOneDuration,
    phaseTwoWindowX18,
  );

  return [
    amount,
    phaseOneTotalAmount,
    phaseOneDaily,
    phaseTwoWindowAmount,
    ZERO_BN,
  ] as ICoindepoSaleDistribution.VestingDataStructOutput;
}
