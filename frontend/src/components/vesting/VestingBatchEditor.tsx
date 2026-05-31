import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  parseVestingBatchCsv,
  vestingBatchToCsvText,
  VESTING_BATCH_CSV_HINT,
  VESTING_BATCH_CSV_PLACEHOLDER,
  type VestingBatchRow,
  type VestingScheduleDefaults,
} from '@/lib/vestingBatch';
import {
  parseVestingBatchFile,
  readVestingBatchFileText,
} from '@/lib/vestingBatchImport';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';

export type VestingBatchLoadMeta = {
  hasScheduleColumns: boolean;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  decimals: number;
  defaults: VestingScheduleDefaults;
  perRowSchedule: boolean;
  onConfirm: (rows: VestingBatchRow[], meta: VestingBatchLoadMeta) => void;
  loadedCount?: number;
};

export function VestingBatchEditor({
  value,
  onChange,
  decimals,
  defaults,
  perRowSchedule,
  onConfirm,
  loadedCount,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const finishLoad = (
    rows: VestingBatchRow[],
    hasScheduleColumns: boolean,
    csvText?: string,
    successMessage?: string,
  ) => {
    const keepScheduleCols = perRowSchedule || hasScheduleColumns;
    onChange(csvText ?? vestingBatchToCsvText(rows, keepScheduleCols));
    onConfirm(rows, { hasScheduleColumns });
    toast.success(
      successMessage ??
        `${rows.length} vesting row${rows.length === 1 ? '' : 's'} loaded`,
    );
  };

  const loadFromText = () => {
    const { rows, hasScheduleColumns } = parseVestingBatchCsv(value, decimals, defaults);
    if (!rows.length) {
      toast.error('No valid rows — use address,amount at minimum.');
      return;
    }
    finishLoad(rows, hasScheduleColumns);
  };

  const onFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const text = await readVestingBatchFileText(file);
      const { rows, hasScheduleColumns } = await parseVestingBatchFile(file, decimals, defaults);
      if (!rows.length) {
        toast.error('No valid rows in that file.');
        return;
      }
      finishLoad(
        rows,
        hasScheduleColumns,
        text.trim(),
        `${rows.length} row${rows.length === 1 ? '' : 's'} imported from ${file.name}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const placeholder = perRowSchedule
    ? VESTING_BATCH_CSV_PLACEHOLDER
    : `${VESTING_BATCH_CSV_PLACEHOLDER.split('\n')[0]}\n(address,amount only — same schedule for all)`;

  const hint = perRowSchedule
    ? `${VESTING_BATCH_CSV_HINT} Per-row columns are read from each line or import file.`
    : `${VESTING_BATCH_CSV_HINT} Import a file with schedule columns to auto-enable per-row schedules.`;

  return (
    <>
      <Textarea
        label="Recipient list"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        hint={hint}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(e) => void onFileSelected(e.target.files?.[0])}
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          loading={importing}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Import CSV / Excel
        </Button>
        <Button className="mt-0" disabled={!value.trim()} onClick={loadFromText}>
          Load recipients
        </Button>
      </div>

      {loadedCount != null && loadedCount > 0 ? (
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
          {loadedCount} recipient{loadedCount === 1 ? '' : 's'} loaded — use the review panel below
          to inspect each schedule.
        </p>
      ) : null}
    </>
  );
}
