/** Matches `@tokenops/sdk/fhe-disperse` `DisperseMode`. */
export type DisperseMode = 'wallet' | 'direct' | 'wallet-token-fee';

export type DisperseWizardStepId =
  | 'mode'
  | 'register'
  | 'approve'
  | 'recipients'
  | 'preflight'
  | 'disperse';

export type DisperseWizardStepDef = {
  id: DisperseWizardStepId;
  title: string;
  subtitle: string;
};

/**
 * ConfiDrop policy caps (TokenOps reference deployment defaults).
 * Our singleton has on-chain limits set to 0 (unlimited); the app enforces these instead.
 */
export const DISPERSE_POLICY_BATCH_CAPS: Record<DisperseMode, number> = {
  wallet: 30,
  direct: 20,
  'wallet-token-fee': 5,
};

export function modeRequiresRegistration(mode: DisperseMode): boolean {
  return mode !== 'direct';
}

export function modeRequiresSubwalletApproval(mode: DisperseMode): boolean {
  return mode !== 'direct';
}

export function maxRecipientsForMode(mode: DisperseMode): number {
  return DISPERSE_POLICY_BATCH_CAPS[mode];
}

export function getDisperseWizardSteps(mode: DisperseMode): DisperseWizardStepDef[] {
  const steps: DisperseWizardStepDef[] = [
    { id: 'mode', title: 'Mode', subtitle: 'Choose path' },
  ];
  if (modeRequiresRegistration(mode)) {
    steps.push({ id: 'register', title: 'Register', subtitle: 'Deploy wallet pair' });
  }
  steps.push({
    id: 'approve',
    title: modeRequiresSubwalletApproval(mode) ? 'Approve wallets' : 'Allow disperse',
    subtitle: modeRequiresSubwalletApproval(mode) ? 'Token on subwallets' : 'Operator on balance',
  });
  steps.push(
    { id: 'recipients', title: 'Recipients', subtitle: 'Bulk list' },
    { id: 'preflight', title: 'Preflight', subtitle: 'Readiness check' },
    { id: 'disperse', title: 'Disperse', subtitle: 'Encrypt & send' },
  );
  return steps;
}

export function getNextStepAfterMode(mode: DisperseMode): DisperseWizardStepId {
  return modeRequiresRegistration(mode) ? 'register' : 'approve';
}

export function disperseStepLabel(
  mode: DisperseMode,
  stepId: DisperseWizardStepId,
  label: string,
): string {
  const steps = getDisperseWizardSteps(mode);
  const index = steps.findIndex((s) => s.id === stepId);
  return index >= 0 ? `Step ${index + 1} — ${label}` : label;
}

export function isDisperseWizardStepValid(mode: DisperseMode, stepId: string): stepId is DisperseWizardStepId {
  return getDisperseWizardSteps(mode).some((s) => s.id === stepId);
}

export type DisperseModeMeta = {
  id: DisperseMode;
  title: string;
  batchCap: number;
  summary: string;
  howItWorks: string[];
  setupNote: string;
  feeNote: string;
};

export const DISPERSE_MODE_OPTIONS: DisperseModeMeta[] = [
  {
    id: 'wallet',
    title: 'Wallet (gas fee)',
    batchCap: DISPERSE_POLICY_BATCH_CAPS.wallet,
    summary:
      'Pull confidential tokens from your balance into two personal subwallets, then pay each recipient from those wallets in one transaction.',
    howItWorks: [
      'You register once — the singleton deploys two deterministic subwallets tied to your admin wallet.',
      'Tokens move from your confidential balance → subwallets → recipients. Individual amounts stay encrypted on-chain.',
      'The SDK encrypts every recipient amount plus two subtotals (one per subwallet) in a single FHE batch.',
    ],
    setupNote:
      'Requires wallet-pair registration, subwallet approval, and allow-disperse on your balance.',
    feeNote:
      'Protocol fee is paid in Sepolia ETH (msg.value), typically per recipient. Network gas is separate.',
  },
  {
    id: 'direct',
    title: 'Direct (gas fee)',
    batchCap: DISPERSE_POLICY_BATCH_CAPS.direct,
    summary:
      'Skip subwallets. The singleton calls confidentialTransferFrom on your balance once per recipient.',
    howItWorks: [
      'No wallet-pair registration required for this mode.',
      'You approve the disperse singleton as an ERC-7984 operator on your confidential token.',
      'Each recipient amount is encrypted and transferred directly from your balance in one transaction.',
    ],
    setupNote: 'Only allow-disperse on your balance is required — no wallet-pair registration or subwallet approval.',
    feeNote:
      'Protocol fee is paid in Sepolia ETH (msg.value), per recipient. Network gas is separate.',
  },
  {
    id: 'wallet-token-fee',
    title: 'Wallet (token fee)',
    batchCap: DISPERSE_POLICY_BATCH_CAPS['wallet-token-fee'],
    summary:
      'Same subwallet routing as Wallet mode, but the protocol fee is a percentage of the total payout in the confidential token — not ETH.',
    howItWorks: [
      'Same registration and subwallet flow as Wallet (gas fee) mode.',
      'No ETH protocol fee on the disperse transaction itself.',
      'A BPS fee on the encrypted subtotals is withheld in the contract’s confidential fee reserve.',
    ],
    setupNote:
      'Requires wallet-pair registration, subwallet approval, and allow-disperse on your balance.',
    feeNote:
      'Protocol fee is charged in the same confidential token (BPS on payout). Ensure balance covers payout + fee. Network gas is still paid in ETH.',
  },
];

export function getDisperseModeMeta(mode: DisperseMode): DisperseModeMeta {
  return DISPERSE_MODE_OPTIONS.find((m) => m.id === mode) ?? DISPERSE_MODE_OPTIONS[0]!;
}

export function isWithinPolicyBatchCap(mode: DisperseMode, recipientCount: number): boolean {
  return recipientCount > 0 && recipientCount <= DISPERSE_POLICY_BATCH_CAPS[mode];
}

export function policyBatchCapExceededMessage(mode: DisperseMode, recipientCount: number): string | null {
  const cap = DISPERSE_POLICY_BATCH_CAPS[mode];
  if (recipientCount <= cap) return null;
  const meta = getDisperseModeMeta(mode);
  return `${meta.title} allows at most ${cap} recipients per transaction (you have ${recipientCount}). Split the list or pick another mode.`;
}

export function maxRecipientsForPolicy(): number {
  return Math.max(...Object.values(DISPERSE_POLICY_BATCH_CAPS));
}
