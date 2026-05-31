import { useAccount } from 'wagmi';
import { useAirdropIsSignatureClaimed } from '@tokenops/sdk/fhe-airdrop/react';
import { AlreadyClaimedAirdropModal } from '@/components/claim/AlreadyClaimedAirdropModal';
import { ClaimModalBackdrop } from '@/components/claim/ClaimModalBackdrop';
import { EligibleAirdropModal } from '@/components/claim/EligibleAirdropModal';
import { isAlreadyClaimedModalDismissed, isEligibleModalDismissed } from '@/lib/eligibleAirdropHint';
import type { StoredClaimRow } from '@/lib/supabase/claimsRepository';

type Props = {
  claim: StoredClaimRow;
  onClose: () => void;
};

/**
 * Picks eligible vs already-claimed UI for ?airdrop= links once claim payload is known.
 */
export function CampaignLinkModal({ claim, onClose }: Props) {
  const { address } = useAccount();

  const alreadyClaimed = useAirdropIsSignatureClaimed({
    address: claim.airdropAddress,
    user: address,
    encryptedAmountHandle: claim.payload.encryptedInput.handle,
  });

  if (!address) return null;

  // Only wait on the first on-chain read. Background refetches must not unmount the modal
  // (that caused a visible double flicker + confetti restart).
  const checkingClaimedFirstTime =
    alreadyClaimed.isLoading && alreadyClaimed.data === undefined;

  if (checkingClaimedFirstTime) {
    return <ClaimModalBackdrop />;
  }

  if (alreadyClaimed.data === true) {
    if (isAlreadyClaimedModalDismissed(address, claim.airdropAddress)) {
      return null;
    }
    return <AlreadyClaimedAirdropModal claim={claim} onClose={onClose} />;
  }

  if (isEligibleModalDismissed(address, claim.airdropAddress)) {
    return null;
  }

  return <EligibleAirdropModal claim={claim} onClose={onClose} onSkip={onClose} />;
}
