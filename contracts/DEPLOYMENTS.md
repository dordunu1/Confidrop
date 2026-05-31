# Audited TokenOps deployments (Sepolia)

ConfiDrop does **not** redeploy the core distribution logic. The app calls **audited TokenOps contracts** already live on Sepolia via `@tokenops/sdk` — same addresses in [addresses.json](./addresses.json).


## What we use on-chain

| Role | Contract | Sepolia address | Source |
|------|----------|-----------------|--------|
| Confidential airdrop factory | `ConfidentialAirdrop` factory | `0xb0F59Eb4da1dE9cCAEEA9fbF162298E64E9d856b` | [addresses.json](./addresses.json) |
| Confidential disperse singleton | `DisperseConfidential` | `0x9695FFdD8223bEF6183A0fB78Bb2CA244CAce285` | [addresses.json](./addresses.json) |
| Confidential vesting factory | `ConfidentialVesting` factory | `0xC060FB0618F236f1fCDeAAcD4E8F2CF3c731353c` | [addresses.json](./addresses.json) |
| Example ERC-7984 token | cZAMAMock (and others from Zama registry) | see `config/official-sepolia.json` | Sepolia test tokens |

Per-campaign **airdrop clone** addresses and per-user **disperse wallet pairs** are created at runtime by those factories — not checked into this repo.

## Local ABI copies

Under [abi/](./abi/) we keep JSON ABIs for explorers, scripts, and reviewers. They match `@tokenops/sdk` v1.x and can be refreshed after `npm install` in `frontend/`:

```bash
cd frontend && npm install
node ../contracts/scripts/sync-abis-from-sdk.mjs
```

Exports: airdrop factory, disperse singleton, vesting factory, and vesting manager (batch create / claim live on the manager clone).

The SDK bundles ABIs in JavaScript; this script re-exports the same definitions to JSON for the `contracts/` folder.

## Verified Solidity backup (BlockScout)

Full verified source trees for the three TokenOps Sepolia deployments are under [tokenops-sepolia/](./tokenops-sepolia/) — pulled from BlockScout for offline review and Remix. **Reference only;** ConfiDrop still calls the live addresses above via the SDK.

```bash
node contracts/scripts/sync-sources-from-blockscout.mjs
# or: cd contracts && npm run sync-sources
```

Each subfolder includes `metadata.json` (address, compiler, explorer link) plus the main contract and its dependency files as verified on-chain.

## If you need custom Solidity later

Add `contracts/src/` only for **your own** ERC-7984 wrapper or mock token. Keep using TokenOps factory/singleton for airdrop and disperse unless you have a strong reason to fork them.

Official references:

- [TokenOps — Confidential Airdrop](https://docs.tokenops.xyz/sdk/fhe-airdrop/overview)
- [TokenOps — Confidential Disperse](https://docs.tokenops.xyz/sdk/fhe-disperse/overview)
- [TokenOps — Confidential Vesting](https://docs.tokenops.xyz/sdk/fhe-vesting/overview)
