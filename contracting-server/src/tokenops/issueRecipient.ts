import type { Address, WalletClient } from 'viem';
import {
  encryptUint64,
  signClaimAuthorization,
  type Encryptor,
} from '@tokenops/sdk/fhe-airdrop';

export async function issueRecipientClaim(params: {
  encryptor: Encryptor;
  walletClient: WalletClient;
  airdropAddress: Address;
  recipient: Address;
  amount: bigint;
  amountLabel: string;
}) {
  const encrypted = await encryptUint64({
    encryptor: params.encryptor,
    contractAddress: params.airdropAddress,
    userAddress: params.recipient,
    value: params.amount,
  });

  const signature = await signClaimAuthorization({
    walletClient: params.walletClient,
    airdropAddress: params.airdropAddress,
    recipient: params.recipient,
    encryptedAmountHandle: encrypted.handle,
  });

  return {
    recipient: params.recipient,
    amount: params.amountLabel,
    encryptedInput: encrypted,
    signature,
  };
}
