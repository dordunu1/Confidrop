import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { isAddress, type Address } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import toast from 'react-hot-toast';
import {
  useBatchCreateVesting,
  useCreateManagerAndGetAddress,
  useCreateVesting,
  useManagerMaxBatchSize,
} from '@tokenops/sdk/fhe-vesting/react';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { CONFIDENTIAL_DECIMALS, TOKENOPS_CONTRACTS } from '@/lib/contracts';
import { parseTokenAmount, formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { randomUserSalt, totalRecipientAmount } from '@/lib/recipients';
import { shortenAddress, cn } from '@/lib/utils';
import { buildVestingParams, waitAndParseAllVestingIds, waitAndParseVestingId } from '@/lib/vestingEvents';
import {
  buildBatchCreateItems,
  chunkArray,
  rowsHaveDistinctSchedules,
  type VestingBatchRow,
  type VestingScheduleDefaults,
} from '@/lib/vestingBatch';
import { AdminActiveVestingsSection } from '@/components/vesting/AdminActiveVestingsSection';
import { VestingBatchEditor } from '@/components/vesting/VestingBatchEditor';
import { VestingBatchRowInspector } from '@/components/vesting/VestingBatchRowInspector';
import { VestingScheduleFields } from '@/components/vesting/VestingScheduleFields';
import {
  isSupabasePublishConfigured,
  publishVestingSchedule,
} from '@/lib/supabase/vestingRepository';
import { publishMetaFromBatchRow, publishMetaFromSingle } from '@/lib/vestingPublishMeta';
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
type ScheduleMode = 'single' | 'batch';

type ScheduleResult =
  | { mode: 'single'; vestingId: `0x${string}`; recipient: Address }
  | { mode: 'batch'; count: number; vestingIds: `0x${string}`[] };

function mergeSharedSchedule(
  rows: VestingBatchRow[],
  shared: Pick<
    VestingScheduleDefaults,
    'durationDays' | 'cliffDays' | 'initialUnlockPct' | 'releaseIntervalSecs'
  >,
): VestingBatchRow[] {
  return rows.map((row) => ({
    ...row,
    durationDays: shared.durationDays,
    cliffDays: shared.cliffDays,
    initialUnlockPct: shared.initialUnlockPct,
    releaseIntervalSecs: shared.releaseIntervalSecs,
  }));
}

function ModeToggle({
  mode,
  onChange,
}: {
  mode: ScheduleMode;
  onChange: (mode: ScheduleMode) => void;
}) {
  return (
    <div className="confidrop-segment-group">
      <button
        type="button"
        className={cn('confidrop-segment', mode === 'single' && 'confidrop-segment--active')}
        onClick={() => onChange('single')}
      >
        Single recipient
      </button>
      <button
        type="button"
        className={cn('confidrop-segment', mode === 'batch' && 'confidrop-segment--active')}
        onClick={() => onChange('batch')}
      >
        Batch vesting
      </button>
    </div>
  );
}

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
  const [scheduleResult, setScheduleResult] = useState<ScheduleResult | null>(null);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('single');
  const [perRowSchedule, setPerRowSchedule] = useState(false);
  const [batchCsv, setBatchCsv] = useState('');
  const [batchRows, setBatchRows] = useState<VestingBatchRow[]>([]);
  const [selectedBatchIndex, setSelectedBatchIndex] = useState(0);

  const [recipientInput, setRecipientInput] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('');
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
  const managerHookAddress = managerAddress ?? '0x0000000000000000000000000000000000000000';

  const createManager = useCreateManagerAndGetAddress({ address: vestingFactory });
  const createVesting = useCreateVesting({
    address: managerHookAddress,
    encryptor: () => zamaSDK?.relayer,
  });
  const batchCreateVesting = useBatchCreateVesting({
    address: managerHookAddress,
    encryptor: () => zamaSDK?.relayer,
  });
  const { data: maxBatchSize } = useManagerMaxBatchSize({ address: managerHookAddress });

  const managerDone = Boolean(managerAddress);
  const operatorDone = managerDone && isManagerOperator === true;
  const scheduleDone = scheduleResult != null;
  const recipientValid = isAddress(recipientInput);
  const parsedAmount = parseTokenAmount(amountLabel, dec);
  const batchTotal = totalRecipientAmount(batchRows);
  const requiredAmount = scheduleMode === 'batch' ? batchTotal : parsedAmount;
  const canFundSchedule = canFundWithBalance(balanceGate, requiredAmount ?? 0n);
  const stepsNeedingBalanceReveal = step === 'schedule';

  const maxBatch = useMemo(() => {
    const n = maxBatchSize != null ? Number(maxBatchSize) : 32;
    return n > 0 ? n : 32;
  }, [maxBatchSize]);

  const batchChunks = useMemo(
    () => (batchRows.length > 0 ? chunkArray(batchRows, maxBatch).length : 0),
    [batchRows.length, maxBatch],
  );

  const scheduleDefaults = useMemo((): VestingScheduleDefaults => {
    const now = Math.floor(Date.now() / 1000);
    return {
      durationDays: Number(durationDays || 30),
      cliffDays: Number(cliffDays || 0),
      initialUnlockPct: Number(initialUnlockPct || 0),
      releaseIntervalSecs,
      startTimestamp: now + 60,
      isRevocable: true,
    };
  }, [durationDays, cliffDays, initialUnlockPct, releaseIntervalSecs]);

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
    setScheduleResult(null);
    setBatchRows([]);
    setBatchCsv('');
    setSelectedBatchIndex(0);
    setStep('manager');
  }, [token]);

  useEffect(() => {
    if (scheduleMode !== 'batch' || perRowSchedule || batchRows.length === 0) return;
    if (rowsHaveDistinctSchedules(batchRows)) return;
    setBatchRows((prev) => mergeSharedSchedule(prev, scheduleDefaults));
  }, [
    scheduleMode,
    perRowSchedule,
    batchRows.length,
    scheduleDefaults.durationDays,
    scheduleDefaults.cliffDays,
    scheduleDefaults.initialUnlockPct,
    scheduleDefaults.releaseIntervalSecs,
  ]);

  useEffect(() => {
    if (selectedBatchIndex >= batchRows.length && batchRows.length > 0) {
      setSelectedBatchIndex(0);
    }
  }, [batchRows.length, selectedBatchIndex]);

  useEffect(() => {
    if (address && !recipientInput && scheduleMode === 'single') {
      setRecipientInput(address);
    }
  }, [address, recipientInput, scheduleMode]);

  const bumpScheduleRefresh = () => setScheduleRefreshKey((k) => k + 1);

  const publishResults = async (
    entries: Array<{
      vestingId: `0x${string}`;
      recipient: Address;
      totalAmount?: bigint;
      meta?: ReturnType<typeof publishMetaFromBatchRow>;
    }>,
    batchId?: string,
  ) => {
    if (!managerAddress || !isSupabasePublishConfigured()) return;
    let failed = 0;
    let firstError: string | undefined;
    for (const entry of entries) {
      try {
        await publishVestingSchedule({
          managerAddress,
          vestingId: entry.vestingId,
          recipient: entry.recipient,
          tokenSymbol: selected?.symbol,
          adminAddress: address,
          batchId,
          totalAmount: entry.totalAmount,
          memberName: entry.meta?.memberName,
          memberRole: entry.meta?.memberRole,
          startTimestamp: entry.meta?.startTimestamp,
          endTimestamp: entry.meta?.endTimestamp,
          cliffSeconds: entry.meta?.cliffSeconds,
          releaseIntervalSecs: entry.meta?.releaseIntervalSecs,
        });
      } catch (e) {
        failed += 1;
        if (!firstError) {
          firstError = humanizeError(e);
        }
      }
    }
    if (failed > 0) {
      toast.error(
        `${failed} schedule(s) could not be indexed for the claim page${firstError ? `: ${firstError}` : ''}`,
        { duration: 8000 },
      );
    }
  };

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

  const onCreateSingleSchedule = async () => {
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
    const initialBps = Math.min(
      10_000,
      Math.max(0, Math.round(Number(initialUnlockPct || 0) * 100)),
    );
    try {
      toast.loading('Creating confidential vesting…', { id: 'vest-schedule' });
      const hash = await createVesting.mutateAsync({
        params: buildVestingParams({
          recipient: recipientInput as Address,
          startTimestamp: scheduleDefaults.startTimestamp,
          durationDays: scheduleDefaults.durationDays,
          cliffDays: scheduleDefaults.cliffDays,
          releaseIntervalSecs,
          initialUnlockBps: initialBps,
          isRevocable: true,
        }),
        amount: parsedAmount,
      });
      const { vestingId: id } = await waitAndParseVestingId(publicClient, hash);
      setScheduleResult({ mode: 'single', vestingId: id, recipient: recipientInput as Address });
      bumpScheduleRefresh();
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });

      if (isSupabasePublishConfigured()) {
        try {
          await publishVestingSchedule({
            managerAddress,
            vestingId: id,
            recipient: recipientInput as Address,
            tokenSymbol: selected?.symbol,
            adminAddress: address,
            totalAmount: parsedAmount,
            ...publishMetaFromSingle({
              memberName,
              memberRole,
              startTimestamp: scheduleDefaults.startTimestamp,
              durationDays: scheduleDefaults.durationDays,
              cliffDays: scheduleDefaults.cliffDays,
              releaseIntervalSecs,
            }),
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

  const onCreateBatchSchedules = async () => {
    if (
      !managerAddress ||
      !operatorDone ||
      !zamaSDK?.relayer ||
      !publicClient ||
      !batchRows.length
    ) {
      return;
    }

    const rowsForSubmit =
      perRowSchedule || rowsHaveDistinctSchedules(batchRows)
        ? batchRows
        : mergeSharedSchedule(batchRows, scheduleDefaults);
    const items = buildBatchCreateItems(rowsForSubmit, scheduleDefaults);
    const chunks = chunkArray(items, maxBatch);

    try {
      toast.loading(`Creating ${items.length} vesting schedule(s)…`, { id: 'vest-batch' });
      const allIds: `0x${string}`[] = [];
      const allRecipients: Address[] = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]!;
        if (chunks.length > 1) {
          toast.loading(`Batch ${i + 1} of ${chunks.length} (${chunk.length} schedules)…`, {
            id: 'vest-batch',
          });
        }
        const hash = await batchCreateVesting.mutateAsync({ items: chunk });
        const { vestingIds } = await waitAndParseAllVestingIds(publicClient, hash);
        if (vestingIds.length !== chunk.length) {
          throw new Error(
            `Expected ${chunk.length} VestingCreated events, got ${vestingIds.length}`,
          );
        }
        allIds.push(...vestingIds);
        allRecipients.push(...chunk.map((c) => c.params.recipient));
      }

      setScheduleResult({ mode: 'batch', count: allIds.length, vestingIds: allIds });
      bumpScheduleRefresh();
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });

      const publishEntries = allIds.map((vestingId, i) => ({
        vestingId,
        recipient: allRecipients[i]!,
        totalAmount: rowsForSubmit[i]?.amount,
        meta: publishMetaFromBatchRow(rowsForSubmit[i]!, scheduleDefaults.startTimestamp),
      }));
      const batchId = crypto.randomUUID();
      await publishResults(publishEntries, batchId);

      toast.success(
        `${allIds.length} vesting schedule${allIds.length === 1 ? '' : 's'} created on-chain`,
        { id: 'vest-batch' },
      );
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-batch' });
    }
  };

  const onBatchRowsLoaded = (
    rows: VestingBatchRow[],
    meta: { hasScheduleColumns: boolean },
  ) => {
    const usePerRow =
      perRowSchedule || meta.hasScheduleColumns || rowsHaveDistinctSchedules(rows);
    if (meta.hasScheduleColumns || rowsHaveDistinctSchedules(rows)) {
      setPerRowSchedule(true);
    }
    setBatchRows(usePerRow ? rows : mergeSharedSchedule(rows, scheduleDefaults));
    setSelectedBatchIndex(0);
  };

  const creating = createVesting.isPending || batchCreateVesting.isPending;

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--vesting">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Schedule builder
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Confidential vesting</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Team payouts and investor unlocks with encrypted allocations on ERC-7984.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-vesting-unlock-timeline.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <TokenPairToolbar
        description="Pick the confidential token for this vesting manager. Decrypt your balance before creating a schedule."
        balanceHint={
          stepsNeedingBalanceReveal && !balanceGate.revealed
            ? 'Opening your wallet to decrypt balance…'
            : 'Required before Create schedule — confirms you hold enough confidential tokens.'
        }
        autoReveal={stepsNeedingBalanceReveal}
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
              description="Assign confidential amounts with your chosen unlock timeline — one recipient or many in a batch."
            >
              <ZamaGate>
                <ModeToggle
                  mode={scheduleMode}
                  onChange={(next) => {
                    setScheduleMode(next);
                    setScheduleResult(null);
                  }}
                />

                {scheduleDone && scheduleResult?.mode === 'single' ? (
                  <div className="confidrop-panel mb-6 mt-6 p-4">
                    <p className="text-sm font-semibold">Schedule created</p>
                    <p className="mt-2 break-all font-mono text-xs text-[var(--color-text-tertiary)]">
                      {scheduleResult.vestingId}
                    </p>
                    <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
                      Recipients claim on the{' '}
                      <Link to="/claim?tab=vesting" className="font-semibold underline">
                        Claim page
                      </Link>{' '}
                      after connecting the wallet you assigned (
                      {shortenAddress(scheduleResult.recipient)}).
                    </p>
                  </div>
                ) : null}

                {scheduleDone && scheduleResult?.mode === 'batch' ? (
                  <div className="confidrop-panel mb-6 mt-6 p-4">
                    <p className="text-sm font-semibold">
                      {scheduleResult.count} batch schedule{scheduleResult.count === 1 ? '' : 's'}{' '}
                      created
                    </p>
                    <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                      Recipients can claim on the{' '}
                      <Link to="/claim?tab=vesting" className="font-semibold underline">
                        Claim page
                      </Link>{' '}
                      after connecting their wallet. Manage each schedule in the list below.
                    </p>
                  </div>
                ) : null}

                {!scheduleDone && scheduleMode === 'single' ? (
                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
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
                      label="Team member name (optional)"
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                      hint="Stored in your schedule index for easier admin review"
                    />
                    <Input
                      label="Role (optional)"
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      hint="e.g. Engineer, Advisor — shown in manage batch lists"
                    />
                  </div>
                ) : null}

                {!scheduleDone && scheduleMode === 'batch' ? (
                  <div className="mt-6 space-y-4">
                    <label className="confidrop-interactive-row p-4">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={perRowSchedule}
                        onChange={(e) => {
                          setPerRowSchedule(e.target.checked);
                          setBatchRows([]);
                          setSelectedBatchIndex(0);
                        }}
                      />
                      <span>
                        <span className="block text-sm font-semibold">Per-row schedule columns</span>
                        <span className="mt-1 block text-xs text-[var(--color-text-secondary)]">
                          Include member_name and member_role for team labels, or duration_days,
                          cliff_days, initial_pct, and cadence — per-row mode turns on automatically
                          when schedule columns are detected.
                        </span>
                      </span>
                    </label>

                    <VestingBatchEditor
                      value={batchCsv}
                      onChange={setBatchCsv}
                      decimals={dec}
                      defaults={scheduleDefaults}
                      perRowSchedule={perRowSchedule}
                      onConfirm={onBatchRowsLoaded}
                      loadedCount={batchRows.length > 0 ? batchRows.length : undefined}
                    />

                    {batchRows.length > 0 ? (
                      <>
                        <DetailCardsPanel
                          items={[
                            {
                              id: 'count',
                              label: 'Recipients',
                              value: String(batchRows.length),
                            },
                            {
                              id: 'total',
                              label: 'Total allocation',
                              value: formatBalanceDisplay(batchTotal, dec),
                            },
                            {
                              id: 'batch',
                              label: 'On-chain batches',
                              value:
                                batchChunks <= 1
                                  ? `1 tx (max ${maxBatch} per batch)`
                                  : `${batchChunks} txs (max ${maxBatch} per batch)`,
                            },
                          ]}
                        />

                        <VestingBatchRowInspector
                          rows={batchRows}
                          decimals={dec}
                          selectedIndex={selectedBatchIndex}
                          onSelectedIndexChange={setSelectedBatchIndex}
                          perRowSchedule={perRowSchedule}
                        />
                      </>
                    ) : null}
                  </div>
                ) : null}

                {!scheduleDone ? (
                  <>
                    {scheduleMode === 'single' ? (
                      <VestingScheduleFields
                        className="mt-6"
                        durationDays={durationDays}
                        onDurationDaysChange={setDurationDays}
                        cliffDays={cliffDays}
                        onCliffDaysChange={setCliffDays}
                        initialUnlockPct={initialUnlockPct}
                        onInitialUnlockPctChange={setInitialUnlockPct}
                        releaseIntervalSecs={releaseIntervalSecs}
                        onReleaseIntervalSecsChange={setReleaseIntervalSecs}
                      />
                    ) : batchRows.length === 0 ? (
                      <VestingScheduleFields
                        className="mt-6"
                        durationDays={durationDays}
                        onDurationDaysChange={setDurationDays}
                        cliffDays={cliffDays}
                        onCliffDaysChange={setCliffDays}
                        initialUnlockPct={initialUnlockPct}
                        onInitialUnlockPctChange={setInitialUnlockPct}
                        releaseIntervalSecs={releaseIntervalSecs}
                        onReleaseIntervalSecsChange={setReleaseIntervalSecs}
                        showDescription
                      />
                    ) : !perRowSchedule ? (
                      <div className="confidrop-panel mt-6 p-4">
                        <p className="text-sm font-semibold">Shared schedule</p>
                        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                          Adjusting these updates every loaded recipient. Use the selector above
                          to preview each address.
                        </p>
                        <VestingScheduleFields
                          className="mt-4"
                          durationDays={durationDays}
                          onDurationDaysChange={setDurationDays}
                          cliffDays={cliffDays}
                          onCliffDaysChange={setCliffDays}
                          initialUnlockPct={initialUnlockPct}
                          onInitialUnlockPctChange={setInitialUnlockPct}
                          releaseIntervalSecs={releaseIntervalSecs}
                          onReleaseIntervalSecsChange={setReleaseIntervalSecs}
                          showDescription={false}
                        />
                      </div>
                    ) : null}

                    <FundBalanceGuide
                      className="mt-4"
                      gate={balanceGate}
                      requiredAmount={requiredAmount}
                      pair={selected}
                      actionLabel={
                        scheduleMode === 'batch'
                          ? 'create these vesting schedules'
                          : 'create this vesting schedule'
                      }
                    />

                    <Button
                      className="mt-5"
                      loading={creating}
                      disabled={
                        !managerAddress ||
                        !operatorDone ||
                        scheduleDone ||
                        !canFundSchedule ||
                        (scheduleMode === 'single'
                          ? !recipientValid || !parsedAmount
                          : batchRows.length === 0)
                      }
                      onClick={() =>
                        void (scheduleMode === 'batch'
                          ? onCreateBatchSchedules()
                          : onCreateSingleSchedule())
                      }
                    >
                      {scheduleDone
                        ? 'Schedule created'
                        : scheduleMode === 'batch'
                          ? `Create ${batchRows.length || ''} batch schedule${batchRows.length === 1 ? '' : 's'}`.trim()
                          : 'Create schedule'}
                    </Button>
                  </>
                ) : null}
              </ZamaGate>
            </WizardSection>
          )}

          <AdminActiveVestingsSection refreshKey={String(scheduleRefreshKey)} />
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
