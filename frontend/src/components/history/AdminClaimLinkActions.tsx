import { Link } from 'react-router-dom';
import type { Address } from 'viem';
import toast from 'react-hot-toast';
import { buildCampaignClaimUrl } from '@/lib/claimLinks';
import { Button } from '@/components/ui/Button';

export function AdminClaimLinkActions({ airdropAddress }: { airdropAddress: Address }) {
  const claimPath = `/claim?airdrop=${encodeURIComponent(airdropAddress)}`;
  const claimUrl = buildCampaignClaimUrl(airdropAddress);

  const copy = (text: string, message: string) => {
    void navigator.clipboard.writeText(text).then(
      () => toast.success(message),
      () => toast.error('Could not copy to clipboard'),
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        to={claimPath}
        className="text-xs font-semibold underline underline-offset-2"
      >
        Open
      </Link>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => copy(claimUrl, 'Claim link copied')}
      >
        Copy link
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => copy(airdropAddress, 'Campaign address copied')}
      >
        Copy address
      </Button>
    </div>
  );
}
