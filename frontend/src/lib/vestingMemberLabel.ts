import { shortenAddress } from '@/lib/utils';

type MemberFields = {
  memberName?: string;
  memberRole?: string;
  recipient?: string;
  address?: string;
};

function resolveAddress(row: MemberFields): string {
  return row.recipient ?? row.address ?? '';
}

/** Human label for admin UI: "Alice · Engineer" or shortened address. */
export function formatVestingMemberLabel(row: MemberFields): string {
  const parts: string[] = [];
  if (row.memberName?.trim()) parts.push(row.memberName.trim());
  if (row.memberRole?.trim()) parts.push(row.memberRole.trim());
  if (parts.length) return parts.join(' · ');
  const addr = resolveAddress(row);
  return addr ? shortenAddress(addr, 8, 6) : 'Unknown';
}

/** Dropdown / list secondary line: name · role · address when name present. */
export function formatVestingMemberDetail(row: MemberFields): string {
  const label = formatVestingMemberLabel(row);
  const addr = resolveAddress(row);
  if (row.memberName?.trim() && addr) {
    return `${label} · ${shortenAddress(addr, 8, 6)}`;
  }
  return label;
}
