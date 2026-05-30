# Audited TokenOps deployments (Sepolia)

ConfiDrop does **not** redeploy the core distribution logic. The app calls **audited TokenOps contracts** already live on Sepolia via `@tokenops/sdk` — same addresses in [addresses.json](./addresses.json).

This satisfies the bounty **“smart contract + frontend”** requirement: the smart-contract layer is real on-chain bytecode (factory, disperse singleton, runtime clones/wallets), integrated through the official SDK. The bounty does **not** require you to paste TokenOps Solidity into your repo or deploy your own unaudited fork.

## What we use on-chain

| Role | Contract | Sepolia address | Source |
|------|----------|-----------------|--------|
| Confidential airdrop factory | `ConfidentialAirdrop` factory | `0xbE6A3B78B36684fFee48De77d47Bc3393F5Acd4c` | TokenOps SDK registry |
| Confidential disperse singleton | `DisperseConfidential` | `0x710dD9885Cc9986EfD234E7719483147a6d8DBb4` | TokenOps SDK registry |
| Confidential vesting factory | `ConfidentialVesting` factory | `0xA87701CE9A52D43681600583a99c85b50DbE3150` | TokenOps SDK registry |
| Example ERC-7984 token | cZAMAMock (and others from Zama registry) | see `config/official-sepolia.json` | Sepolia test tokens |

Per-campaign **airdrop clone** addresses and per-user **disperse wallet pairs** are created at runtime by those factories — not checked into this repo.

## Local ABI copies

Under [abi/](./abi/) we keep JSON ABIs for explorers, scripts, and reviewers. They match `@tokenops/sdk` v1.x and can be refreshed after `npm install` in `frontend/`:

```bash
cd frontend && npm install
node ../contracts/scripts/sync-abis-from-sdk.mjs
```

The SDK bundles ABIs in JavaScript; this script re-exports the same definitions to JSON for the `contracts/` folder.

## If you need custom Solidity later

Add `contracts/src/` only for **your own** ERC-7984 wrapper or mock token. Keep using TokenOps factory/singleton for airdrop and disperse unless you have a strong reason to fork them.

Official references:

- [TokenOps — Confidential Airdrop](https://docs.tokenops.xyz/sdk/fhe-airdrop/overview)
- [TokenOps — Confidential Disperse](https://docs.tokenops.xyz/sdk/fhe-disperse/overview)
- [TokenOps — Confidential Vesting](https://docs.tokenops.xyz/sdk/fhe-vesting/overview)
