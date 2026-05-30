import { useEffect, useMemo, useState } from 'react';
import { zeroAddress } from 'viem';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import toast from 'react-hot-toast';
import { useAllow, useConfidentialBalance, useIsAllowed } from '@zama-fhe/react-sdk';
import { humanizeError } from '@/lib/humanizeError';

export type BalanceGateSnapshot = {
  revealed: boolean;
  balance: bigint | undefined;
  isBusy: boolean;
};

export function useRevealedConfidentialBalance(tokenAddress: Address | undefined) {
  const { isConnected, address } = useAccount();
  const confAddr = tokenAddress;

  const [revealed, setRevealed] = useState(false);
  const [balanceRequested, setBalanceRequested] = useState(false);

  const { data: allowedRaw, isLoading: allowCheckLoading } = useIsAllowed({
    contractAddresses: [confAddr ?? zeroAddress],
  });
  const allowed = confAddr ? allowedRaw : false;
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();
  const {
    data: decryptedBalance,
    isLoading: confLoading,
    error: confError,
  } = useConfidentialBalance(
    { tokenAddress: confAddr ?? zeroAddress },
    { enabled: balanceRequested && Boolean(confAddr) && isConnected },
  );

  useEffect(() => {
    setRevealed(false);
    setBalanceRequested(false);
  }, [confAddr]);

  useEffect(() => {
    if (!balanceRequested || confLoading) return;
    if (confError) {
      toast.error(humanizeError(confError));
      setRevealed(false);
      setBalanceRequested(false);
      return;
    }
    if (decryptedBalance !== undefined) {
      setRevealed(true);
    }
  }, [balanceRequested, confLoading, confError, decryptedBalance]);

  const isBusy = isAllowing || confLoading;

  const onDecrypt = async () => {
    if (!confAddr || !address || allowCheckLoading) return;
    try {
      if (allowed !== true) {
        await allow([confAddr]);
      }
      setBalanceRequested(true);
    } catch (e) {
      toast.error(humanizeError(e));
      setRevealed(false);
      setBalanceRequested(false);
    }
  };

  const hideBalance = () => {
    setRevealed(false);
    setBalanceRequested(false);
  };

  const toggleDecrypt = () => {
    if (revealed) hideBalance();
    else void onDecrypt();
  };

  const snapshot: BalanceGateSnapshot = useMemo(
    () => ({
      revealed,
      balance: revealed && decryptedBalance !== undefined ? decryptedBalance : undefined,
      isBusy,
    }),
    [revealed, decryptedBalance, isBusy],
  );

  return {
    revealed,
    decryptedBalance: revealed ? decryptedBalance : undefined,
    isBusy,
    isConnected,
    toggleDecrypt,
    snapshot,
  };
}
