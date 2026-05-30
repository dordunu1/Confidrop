import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { parseRecipientsCsv, type RecipientRow } from '@/lib/recipients';
import { parseRecipientsFile, recipientsToCsvText } from '@/lib/recipientImport';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';

type Props = {
  value: string;
  onChange: (value: string) => void;
  decimals: number;
  onConfirm: (rows: RecipientRow[]) => void;
  confirmLabel: string;
  placeholder?: string;
  loadedCount?: number;
  loadedSummary?: string;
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
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const loadFromText = () => {
    const rows = parseRecipientsCsv(value, decimals);
    if (!rows.length) {
      toast.error('No valid rows — use address,amount (or upload CSV / Excel with those columns).');
      return;
    }
    onChange(recipientsToCsvText(rows));
    onConfirm(rows);
    toast.success(`${rows.length} recipient${rows.length === 1 ? '' : 's'} loaded`);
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
      onChange(recipientsToCsvText(rows));
      onConfirm(rows);
      toast.success(`${rows.length} recipient${rows.length === 1 ? '' : 's'} imported from ${file.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <>
      <Textarea
        label="Recipient list"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        hint="One row per recipient: wallet address and amount. Or import .csv / .xls / .xlsx below."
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
          {confirmLabel}
        </Button>
      </div>

      {loadedCount != null && loadedCount > 0 && loadedSummary ? (
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">{loadedSummary}</p>
      ) : null}
    </>
  );
}
