import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import type { AdminAirdropCampaign } from '@/lib/supabase/adminRepository';
import { formatActivityDateShort } from '@/lib/activityFormat';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { cn, shortenAddress } from '@/lib/utils';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

type Props = {
  campaigns: AdminAirdropCampaign[];
  value: AdminAirdropCampaign | null;
  onChange: (campaign: AdminAirdropCampaign) => void;
  placeholder?: string;
  className?: string;
};

type MenuPosition = {
  top: number;
  left: number;
  width: number;
};

function campaignLabel(campaign: AdminAirdropCampaign): string {
  return campaign.tokenSymbol ?? 'Confidential token';
}

function campaignMeta(campaign: AdminAirdropCampaign): string {
  return `${shortenAddress(campaign.airdropAddress, 8, 6)} · ${formatActivityDateShort(campaign.createdAt)}`;
}

export function AirdropCampaignPicker({
  campaigns,
  value,
  onChange,
  placeholder = 'Select campaign',
  className,
}: Props) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition>({ top: 0, left: 0, width: 280 });

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 280);

    setMenuPos({
      top: rect.bottom + 6,
      left: rect.right - width,
      width,
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    updateMenuPosition();

    const onLayoutChange = () => updateMenuPosition();
    window.addEventListener('resize', onLayoutChange);
    window.addEventListener('scroll', onLayoutChange, true);

    return () => {
      window.removeEventListener('resize', onLayoutChange);
      window.removeEventListener('scroll', onLayoutChange, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const label = value ? campaignLabel(value) : placeholder;
  const meta = value ? campaignMeta(value) : null;

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        className="confidrop-token-trigger w-full text-sm"
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            if (next) updateMenuPosition();
            return next;
          });
        }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {value ? (
            <TokenAvatar
              label={label}
              shielded
              iconSlug={iconSlugFromSymbol(label)}
              size="sm"
            />
          ) : null}
          <span className="min-w-0 text-left">
            <span className="block truncate text-[var(--color-text-primary)]">{label}</span>
            {meta ? (
              <span className="block truncate font-mono text-[0.68rem] font-normal text-[var(--color-text-tertiary)]">
                {meta}
              </span>
            ) : null}
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 opacity-60', open && 'rotate-180')} />
      </button>

      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              className="confidrop-token-menu confidrop-token-menu--portal"
              style={{
                top: menuPos.top,
                left: menuPos.left,
                width: menuPos.width,
              }}
            >
              {campaigns.map((campaign) => {
                const rowLabel = campaignLabel(campaign);
                const active = value?.airdropAddress === campaign.airdropAddress;
                return (
                  <button
                    key={campaign.airdropAddress}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cn(
                      'confidrop-token-option confidrop-token-option--stacked',
                      active && 'confidrop-token-option--active',
                    )}
                    onClick={() => {
                      onChange(campaign);
                      setOpen(false);
                    }}
                  >
                    <TokenAvatar
                      label={rowLabel}
                      shielded
                      iconSlug={iconSlugFromSymbol(rowLabel)}
                      size="sm"
                    />
                    <span className="min-w-0 text-left">
                      <span className="block truncate font-medium text-[var(--color-text-primary)]">
                        {rowLabel}
                      </span>
                      <span className="block truncate font-mono text-[0.68rem] font-normal text-[var(--color-text-tertiary)]">
                        {campaignMeta(campaign)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
