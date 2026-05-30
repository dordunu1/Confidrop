import type { Address } from 'viem';

/** ~year 2033 — uint48 operator deadline for ERC-7984 setOperator. */
export const OPERATOR_DEADLINE = 2_000_000_000 as const;

export type OperatorTarget = {
  label: string;
  address: Address;
};
