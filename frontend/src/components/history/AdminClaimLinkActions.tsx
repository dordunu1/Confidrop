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
    <div className="flex items-center gap-2 whitespace-nowrap">
      <Link
        to={claimPath}
        className="shrink-0 text-xs font-semibold underline underline-offset-2"
      >
        Open
      </Link>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0"
        onClick={() => copy(claimUrl, 'Claim link copied')}
      >
        Copy link
      </Button>
    </div>
  );
}
