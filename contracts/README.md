# Contracts folder

Sepolia addresses, ABI exports, and optional deploy tooling for ConfiDrop.

## Live addresses

See [addresses.json](./addresses.json) — used by the frontend via `frontend/src/lib/contracts.ts`.

| Contract | Sepolia |
|----------|---------|
| Confidential airdrop factory | `0xb0F59Eb4da1dE9cCAEEA9fbF162298E64E9d856b` |
| Disperse confidential singleton | `0x9695FFdD8223bEF6183A0fB78Bb2CA244CAce285` |
| Confidential vesting factory | `0xC060FB0618F236f1fCDeAAcD4E8F2CF3c731353c` |

Bytecode is TokenOps audited; these are ConfiDrop’s deployed instances.

## ABIs

Regenerate from the installed SDK:

```bash
cd frontend && npm install
npm run sync-abis --prefix ../contracts
```

## Verified sources (reference)

```bash
npm run sync-sources
```

Pulls BlockScout trees into [tokenops-sepolia/](./tokenops-sepolia/).

## Optional redeploy (Sepolia)

Same bytecode, new addresses — only if you need a fresh factory admin wallet.

```bash
cp .env.example .env   # DEPLOYER_PRIVATE_KEY + RPC
npm install
npm run deploy:sepolia
```

Then update `addresses.json` and `frontend/src/lib/contracts.ts`.

See [DEPLOYMENTS.md](./DEPLOYMENTS.md) for reviewer notes.
