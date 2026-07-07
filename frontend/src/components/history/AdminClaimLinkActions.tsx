import type { Address } from 'viem';
import toast from 'react-hot-toast';
import { buildCampaignClaimUrl } from '@/lib/claimLinks';
import { Button } from '@/components/ui/Button';

export function AdminClaimLinkActions({ airdropAddress }: { airdropAddress: Address }) {
  const claimUrl = buildCampaignClaimUrl(airdropAddress);

  const copy = (text: string, message: string) => {
    void navigator.clipboard.writeText(text).then(
      () => toast.success(message),
      () => toast.error('Could not copy to clipboard'),
    );
  };

  return (
    <Button
      variant="secondary"
      size="sm"
      className="shrink-0"
      onClick={() => copy(claimUrl, 'Claim link copied')}
    >
      Copy link
    </Button>
  );
}
