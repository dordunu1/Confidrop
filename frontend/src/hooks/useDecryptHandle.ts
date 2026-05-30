import { useMutation } from '@tanstack/react-query';
import type { Address } from 'viem';
import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';

export function useDecryptHandle() {
  const sdk = useOptionalZamaSDK();

  const mutation = useMutation({
    mutationFn: async ({
      handle,
      contractAddress,
    }: {
      handle: `0x${string}`;
      contractAddress: Address;
    }): Promise<bigint | null> => {
      if (!sdk) throw new Error('Zama SDK not ready');
      if (!handle || /^0x0+$/.test(handle)) return 0n;
      const result = await sdk.userDecrypt([{ handle, contractAddress }]);
      const v = result[handle];
      return typeof v === 'bigint' ? v : null;
    },
  });

  return {
    decrypt: mutation.mutateAsync,
    isDecrypting: mutation.isPending,
  };
}
