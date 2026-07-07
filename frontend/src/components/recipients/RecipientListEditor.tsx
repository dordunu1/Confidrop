import { useRef, useState, useMemo } from 'react';
import { Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  parseRecipientsCsv,
  parseRecipientsPreview,
  type RecipientRow,
} from '@/lib/recipients';
import { parseRecipientsFile, recipientsToCsvText } from '@/lib/recipientImport';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { RecipientPreviewTable } from '@/components/recipients/RecipientPreviewTable';
import { cn } from '@/lib/utils';

type Props = {
  value: string;
  onChange: (value: string) => void;
  decimals: number;
  onConfirm: (rows: RecipientRow[]) => void;
  confirmLabel: string;
  placeholder?: string;
  loadedCount?: number;
  loadedSummary?: string;
  /** Soft cap enforced on load (e.g. policy max for wallet mode). */
  maxRecipients?: number;
  className?: string;
  previewEyebrow?: string;
  readyFilterLabel?: string;
  issuedAddresses?: ReadonlySet<string>;
};

export function RecipientListEditor({
  value,
  onChange,
  decimals,
  onConfirm,
  confirmLabel,
  placeholder = '0xabc…def,1.0\n0x123…456,0.5',
  loadedCount,
  loadedSummary,
  maxRecipients,
  className,
  previewEyebrow = 'Recipients preview',
  readyFilterLabel = 'Ready',
  issuedAddresses,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const previewRows = useMemo(
    () => parseRecipientsPreview(value, decimals, { issuedAddresses }),
    [value, decimals, issuedAddresses],
  );

  const readyCount = previewRows.filter((r) => r.status === 'ready').length;
  const errorCount = previewRows.filter((r) => r.status === 'error').length;

  const confirmRows = (rows: RecipientRow[], source: string) => {
    if (maxRecipients != null && rows.length > maxRecipients) {
      toast.error(
        `Too many recipients (${rows.length}). This mode allows at most ${maxRecipients} per transaction. Split the list or choose another mode.`,
      );
      return;
    }
    onChange(recipientsToCsvText(rows));
    onConfirm(rows);
    toast.success(`${rows.length} recipient${rows.length === 1 ? '' : 's'} ${source}`);
  };

  const loadFromText = () => {
    if (errorCount > 0) {
      toast.error(`Fix ${errorCount} error${errorCount === 1 ? '' : 's'} before loading.`);
      return;
    }
    const rows = parseRecipientsCsv(value, decimals);
    if (!rows.length) {
      toast.error('No valid rows — use address,amount (or upload CSV / Excel with those columns).');
      return;
    }
    confirmRows(rows, 'loaded');
  };

  const onFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const rows = await parseRecipientsFile(file, decimals);
      if (!rows.length) {
        toast.error('No valid rows in that file.');
        return;
      }
      confirmRows(rows, `imported from ${file.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className={cn('recipient-list-editor', className)}>
      <Textarea
        label="Recipient list"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        hint={
          maxRecipients != null
            ? `One row per recipient: wallet address and amount. Up to ${maxRecipients} per transaction for your selected mode.`
            : 'One row per recipient: wallet address and amount. Or import .csv / .xls / .xlsx below.'
        }
      />

      {previewRows.length > 0 ? (
        <RecipientPreviewTable
          rows={previewRows}
          decimals={decimals}
          eyebrow={previewEyebrow}
          readyFilterLabel={readyFilterLabel}
        />
      ) : null}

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
        <Button
          className="mt-0"
          disabled={!value.trim() || readyCount === 0}
          onClick={loadFromText}
        >
          {confirmLabel}
        </Button>
      </div>

      {loadedCount != null && loadedCount > 0 && loadedSummary ? (
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">{loadedSummary}</p>
      ) : previewRows.length > 0 && errorCount > 0 ? (
        <p className="mt-3 text-sm text-[var(--color-error)]">
          {errorCount} row{errorCount === 1 ? '' : 's'} need fixing before you can load.
        </p>
      ) : null}
    </div>
  );
}
