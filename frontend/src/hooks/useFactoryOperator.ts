import type { Address, PublicClient } from 'viem';
import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { erc7984OperatorAbi } from '@tokenops/sdk/fhe-vesting';
import { OPERATOR_DEADLINE } from '@/lib/operator';

export function useFactoryOperatorStatus(
  token: Address | undefined,
  holder: Address | undefined,
  operator: Address | undefined,
) {
  return useReadContract({
    address: token,
    abi: erc7984OperatorAbi,
    functionName: 'isOperator',
    args: holder && operator && token ? [holder, operator] : undefined,
    query: { enabled: Boolean(holder && operator && token) },
  });
}

export function useSetFactoryOperator(token: Address | undefined) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading: confirming } = useWaitForTransactionReceipt({ hash });

  async function setFactoryOperator(operator: Address) {
    if (!token) throw new Error('Select a confidential token first.');
    return writeContractAsync({
      address: token,
      abi: erc7984OperatorAbi,
      functionName: 'setOperator',
      args: [operator, OPERATOR_DEADLINE],
    });
  }

  return { setFactoryOperator, hash, isPending: isPending || confirming, error, reset };
}

export async function waitForReceipt(publicClient: PublicClient, hash: `0x${string}`) {
  return publicClient.waitForTransactionReceipt({ hash });
}
