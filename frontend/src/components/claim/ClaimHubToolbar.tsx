import { HugeiconsIcon } from '@hugeicons/react';
import { GiftIcon, Search01Icon, TimeScheduleIcon } from '@hugeicons/core-free-icons';
import { cn } from '@/lib/utils';

export type ClaimHubTab = 'airdrop' | 'vesting';

type ClaimHubToolbarProps = {
  tab: ClaimHubTab;
  onTabChange: (tab: ClaimHubTab) => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  searchPlaceholder?: string;
};

function ClaimTypePill({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof GiftIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn('claim-type-pill', active && 'claim-type-pill--active')}
    >
      <HugeiconsIcon icon={Icon} size={16} />
      <span>{label}</span>
    </button>
  );
}

export function ClaimHubToolbar({
  tab,
  onTabChange,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'Search campaign ID (0x…)',
}: ClaimHubToolbarProps) {
  return (
    <div className="claim-hub-toolbar" role="tablist" aria-label="Claim type and search">
      <div className="claim-hub-toolbar__tabs">
        <ClaimTypePill
          active={tab === 'airdrop'}
          icon={GiftIcon}
          label="Airdrop claim"
          onClick={() => onTabChange('airdrop')}
        />
        <ClaimTypePill
          active={tab === 'vesting'}
          icon={TimeScheduleIcon}
          label="Vesting claim"
          onClick={() => onTabChange('vesting')}
        />
      </div>
      <div className="claim-hub-toolbar__search">
        <HugeiconsIcon
          icon={Search01Icon}
          size={18}
          className="claim-hub-toolbar__search-icon"
          aria-hidden
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSearchSubmit();
          }}
          placeholder={searchPlaceholder}
          className="claim-hub-toolbar__search-input"
          aria-label="Search campaigns"
        />
        <button type="button" className="claim-hub-toolbar__search-btn" onClick={onSearchSubmit}>
          Search
        </button>
      </div>
    </div>
  );
}
