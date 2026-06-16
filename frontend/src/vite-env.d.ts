/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_RELAYER_WEB_ORIGIN?: string;
  readonly VITE_SEPOLIA_RPC_URL?: string;
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
  readonly VITE_ERC7984_TOKEN_ADDRESS?: string;
  /** On-chain airdrop admin / EIP-712 signer (backend key address). Falls back to connected wallet when unset. */
  readonly VITE_AIRDROP_CLAIM_ADMIN_ADDRESS?: string;
  readonly VITE_ISSUE_API_URL?: string;
  readonly VITE_ISSUE_API_MIN_RECIPIENTS?: string;
  readonly VITE_ISSUE_API_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
