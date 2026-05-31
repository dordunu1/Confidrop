import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { isAddress, type Address } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import toast from 'react-hot-toast';
import {
  useCreateManagerAndGetAddress,
  useCreateVesting,
} from '@tokenops/sdk/fhe-vesting/react';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { CONFIDENTIAL_DECIMALS, TOKENOPS_CONTRACTS } from '@/lib/contracts';
import { parseTokenAmount } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { randomUserSalt } from '@/lib/recipients';
import { shortenAddress } from '@/lib/utils';
import { buildVestingParams, waitAndParseVestingId } from '@/lib/vestingEvents';
import {
  CLIFF_FIELD_HINT,
  describeCliffScenario,
  INITIAL_UNLOCK_HINT,
  RELEASE_INTERVAL_OPTIONS,
} from '@/lib/vestingScheduleExplain';
import { AdminActiveVestingsSection } from '@/components/vesting/AdminActiveVestingsSection';
import {
  isSupabasePublishConfigured,
  publishVestingSchedule,
} from '@/lib/supabase/vestingRepository';
import {
  useFactoryOperatorStatus,
  useSetFactoryOperator,
  waitForReceipt,
} from '@/hooks/useFactoryOperator';
import type { BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';
import { canFundWithBalance, FundBalanceGuide } from '@/components/wizard/FundBalanceGuide';
import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection, WizardStepGrid, type WizardStepDef } from '@/components/wizard/WizardStepGrid';
import { Button } from '@/components/ui/Button';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { Input } from '@/components/ui/Input';
import { TokenPairToolbar } from '@/components/tokens/TokenPairToolbar';
import { useSelectedPair } from '@/hooks/useSelectedPair';

const STEPS: WizardStepDef[] = [
  { id: 'manager', title: 'Deploy manager', subtitle: 'Per-token vault' },
  { id: 'operator', title: 'Approve manager', subtitle: 'Pull tokens' },
  { id: 'schedule', title: 'Create schedule', subtitle: 'Encrypt allocation' },
];

type StepId = (typeof STEPS)[number]['id'];

export function VestingPage() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const zamaSDK = useOptionalZamaSDK();
  const { selected } = useSelectedPair();

  const token = selected?.confidential;
  const dec = CONFIDENTIAL_DECIMALS;

  const [step, setStep] = useState<StepId>('manager');
  const [userSalt] = useState(() => randomUserSalt());
  const [managerAddress, setManagerAddress] = useState<Address | null>(null);
  const [vestingId, setVestingId] = useState<`0x${string}` | null>(null);
  const [recipientInput, setRecipientInput] = useState('');
  const [amountLabel, setAmountLabel] = useState('50');
  const [durationDays, setDurationDays] = useState('7');
  const [cliffDays, setCliffDays] = useState('0');
  const [initialUnlockPct, setInitialUnlockPct] = useState('10');
  const [releaseIntervalSecs, setReleaseIntervalSecs] = useState(0);
  const [balanceGate, setBalanceGate] = useState<BalanceGateSnapshot>({
    revealed: false,
    balance: undefined,
    isBusy: false,
  });

  const { data: isManagerOperator, refetch: refetchManagerOperator } = useFactoryOperatorStatus(
    token,
    address,
    managerAddress ?? undefined,
  );
  const { setFactoryOperator, isPending: settingOperator } = useSetFactoryOperator(token);

  const vestingFactory = TOKENOPS_CONTRACTS.sepolia.confidentialVestingFactory;

  const createManager = useCreateManagerAndGetAddress({ address: vestingFactory });
  const managerHookAddress = managerAddress ?? '0x0000000000000000000000000000000000000000';

  const createVesting = useCreateVesting({
    address: managerHookAddress,
    encryptor: () => zamaSDK?.relayer,
  });

  const managerDone = Boolean(managerAddress);
  const operatorDone = managerDone && isManagerOperator === true;
  const scheduleDone = Boolean(vestingId);
  const recipientValid = isAddress(recipientInput);
  const parsedAmount = parseTokenAmount(amountLabel, dec);
  const canCreateSchedule = canFundWithBalance(balanceGate, parsedAmount);

  const completed = useMemo(() => {
    const s = new Set<string>();
    if (managerDone) s.add('manager');
    if (operatorDone) s.add('operator');
    if (scheduleDone) s.add('schedule');
    return s;
  }, [managerDone, operatorDone, scheduleDone]);

  useEffect(() => {
    if (managerDone && step === 'manager') setStep('operator');
  }, [managerDone, step]);

  useEffect(() => {
    if (operatorDone && step === 'operator') setStep('schedule');
  }, [operatorDone, step]);

  useEffect(() => {
    setManagerAddress(null);
    setVestingId(null);
    setStep('manager');
  }, [token]);

  useEffect(() => {
    if (address && !recipientInput) setRecipientInput(address);
  }, [address, recipientInput]);

  const onDeployManager = async () => {
    if (!token) return;
    try {
      toast.loading('Deploying vesting manager…', { id: 'vest-manager' });
      const { manager } = await createManager.mutateAsync({ token, userSalt });
      setManagerAddress(manager);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });
      toast.success(`Manager at ${shortenAddress(manager)}`, { id: 'vest-manager' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-manager' });
    }
  };

  const onApproveManager = async () => {
    if (!token || !managerAddress) return;
    try {
      toast.loading('Confirm setOperator on your manager…', { id: 'vest-operator' });
      const hash = await setFactoryOperator(managerAddress);
      if (publicClient) await waitForReceipt(publicClient, hash);
      await refetchManagerOperator();
      toast.success('Manager approved', { id: 'vest-operator' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-operator' });
    }
  };

  const onCreateSchedule = async () => {
    if (
      !managerAddress ||
      !operatorDone ||
      !zamaSDK?.relayer ||
      !publicClient ||
      !recipientValid ||
      !parsedAmount
    ) {
      return;
    }
    const now = Math.floor(Date.now() / 1000);
    const initialBps = Math.min(10_000, Math.max(0, Math.round(Number(initialUnlockPct || 0) * 100)));
    try {
      toast.loading('Creating confidential vesting…', { id: 'vest-schedule' });
      const hash = await createVesting.mutateAsync({
        params: buildVestingParams({
          recipient: recipientInput as Address,
          startTimestamp: now + 60,
          durationDays: Number(durationDays || 30),
          cliffDays: Number(cliffDays || 0),
          releaseIntervalSecs,
          initialUnlockBps: initialBps,
          isRevocable: true,
        }),
        amount: parsedAmount,
      });
      const { vestingId: id } = await waitAndParseVestingId(publicClient, hash);
      setVestingId(id);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });

      if (isSupabasePublishConfigured()) {
        try {
          await publishVestingSchedule({
            managerAddress,
            vestingId: id,
            recipient: recipientInput as Address,
            tokenSymbol: selected?.symbol,
            adminAddress: address,
          });
          toast.success('Schedule created — recipient can find it when they connect their wallet', {
            id: 'vest-schedule',
          });
        } catch (e) {
          toast.success('Schedule created on-chain', { id: 'vest-schedule' });
          toast.error(humanizeError(e, 'Could not index schedule for claim page'), {
            id: 'vest-publish',
          });
        }
      } else {
        toast.success('Schedule created on-chain', { id: 'vest-schedule' });
      }
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-schedule' });
    }
  };

  return (
    <div className={FLOW_PAGE_CLASS}>
      <h1 className="text-3xl font-semibold">Confidential vesting</h1>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
        Team payouts and investor unlocks with encrypted allocations on ERC-7984.
      </p>

      <TokenPairToolbar
        description="Pick the confidential token for this vesting manager. Decrypt your balance before creating a schedule."
        balanceHint="Required before Create schedule — confirms you hold enough confidential tokens."
        onBalanceGateChange={setBalanceGate}
      />

      <WalletGate>
        <SepoliaGate>
          <WizardStepGrid
            steps={STEPS}
            currentId={step}
            completedIds={completed}
            onStepClick={(id) => setStep(id as StepId)}
          />

          {step === 'manager' && (
            <WizardSection
              title="Step 1 — Deploy manager"
              description="Create a manager vault for this token."
            >
              <ZamaGate>
                {managerAddress ? (
                  <p className="break-all font-mono text-xs">{managerAddress}</p>
                ) : null}
                <Button
                  className={managerAddress ? 'mt-4' : undefined}
                  loading={createManager.isPending}
                  disabled={!token || Boolean(managerAddress)}
                  onClick={() => void onDeployManager()}
                >
                  {managerAddress ? 'Manager deployed' : 'Deploy manager'}
                </Button>
              </ZamaGate>
            </WizardSection>
          )}

          {step === 'operator' && (
            <WizardSection
              title="Step 2 — Approve manager"
              description="Allow the manager to fund vesting schedules from your confidential balance."
            >
              <DetailCardsPanel
                items={[
                  {
                    id: 'manager',
                    label: 'Manager',
                    value: managerAddress ? shortenAddress(managerAddress) : '—',
                    mono: true,
                  },
                  {
                    id: 'status',
                    label: 'Manager operator',
                    value:
                      !managerAddress
                        ? 'Deploy manager first'
                        : isManagerOperator === undefined
                          ? 'Checking…'
                          : operatorDone
                            ? 'Approved'
                            : 'Not set',
                  },
                ]}
              />
              <Button
                className="mt-5"
                loading={settingOperator}
                disabled={operatorDone || !token || !managerAddress}
                onClick={() => void onApproveManager()}
              >
                {operatorDone ? 'Manager approved' : 'Set manager as operator'}
              </Button>
            </WizardSection>
          )}

          {step === 'schedule' && (
            <WizardSection
              title="Step 3 — Create schedule"
              description="Assign a confidential amount to a recipient with your chosen unlock timeline."
            >
              <ZamaGate>
                {scheduleDone && vestingId ? (
                  <div className="mb-6 border border-[var(--color-border-light)] bg-[var(--color-surface)] p-4">
                    <p className="text-sm font-semibold">Schedule created</p>
                    <p className="mt-2 break-all font-mono text-xs text-[var(--color-text-tertiary)]">
                      {vestingId}
                    </p>
                    <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
                      Recipients claim on the{' '}
                      <Link to="/claim?tab=vesting" className="font-semibold underline">
                        Claim page
                      </Link>{' '}
                      after connecting the wallet you assigned ({shortenAddress(recipientInput as Address)}).
                    </p>
                  </div>
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Recipient address"
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                  />
                  <Input
                    label="Total amount"
                    inputMode="decimal"
                    value={amountLabel}
                    onChange={(e) => setAmountLabel(e.target.value)}
                    hint={`${dec} decimals`}
                  />
                  <Input
                    label="Duration (days)"
                    inputMode="numeric"
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                  />
                  <Input
                    label="Cliff (days)"
                    inputMode="numeric"
                    value={cliffDays}
                    onChange={(e) => setCliffDays(e.target.value)}
                    hint={CLIFF_FIELD_HINT}
                  />
                  <Input
                    label="Initial unlock (%)"
                    inputMode="numeric"
                    value={initialUnlockPct}
                    onChange={(e) => setInitialUnlockPct(e.target.value)}
                    hint={INITIAL_UNLOCK_HINT}
                  />
                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                      Unlock cadence
                    </span>
                    <select
                      className="w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 text-sm"
                      value={releaseIntervalSecs}
                      onChange={(e) => setReleaseIntervalSecs(Number(e.target.value))}
                    >
                      {RELEASE_INTERVAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1.5 block text-xs text-[var(--color-text-tertiary)]">
                      Use continuous for smooth unlocks during the day. Daily steps only add more
                      at each midnight (UTC).
                    </span>
                  </label>
                </div>
                <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
                  {describeCliffScenario({
                    durationDays: Number(durationDays || 0),
                    cliffDays: Number(cliffDays || 0),
                    initialUnlockPct: Number(initialUnlockPct || 0),
                  })}
                </p>
                <FundBalanceGuide
                  className="mt-4"
                  gate={balanceGate}
                  requiredAmount={parsedAmount}
                  pair={selected}
                  actionLabel="create this vesting schedule"
                />
                <Button
                  className="mt-5"
                  loading={createVesting.isPending}
                  disabled={
                    !managerAddress ||
                    !operatorDone ||
                    !recipientValid ||
                    !parsedAmount ||
                    scheduleDone ||
                    !canCreateSchedule
                  }
                  onClick={() => void onCreateSchedule()}
                >
                  {scheduleDone ? 'Schedule created' : 'Create schedule'}
                </Button>
              </ZamaGate>
            </WizardSection>
          )}

          <AdminActiveVestingsSection refreshKey={vestingId} />
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
