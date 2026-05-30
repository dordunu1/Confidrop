import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';
import { Card } from '@/components/ui/Card';

export function ZamaGate({ children }: { children: React.ReactNode }) {
  const sdk = useOptionalZamaSDK();

  if (!sdk?.relayer) {
    return (
      <Card className="mt-4">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Initializing FHE session… ensure you are on Sepolia with a connected wallet.
        </p>
      </Card>
    );
  }

  return <>{children}</>;
}
