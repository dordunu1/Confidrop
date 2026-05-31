# Contracts folder (on-chain integration reference)

**Not a custom Solidity deploy repo.** ConfiDrop’s distribution logic lives on Sepolia as **TokenOps’ audited factory and disperse singleton**, called via `@tokenops/sdk` from the frontend.

See [DEPLOYMENTS.md](./DEPLOYMENTS.md) for addresses and bounty FAQ.

Verified **Solidity source backups** (from Sepolia BlockScout) live under [tokenops-sepolia/](./tokenops-sepolia/) — reference only; ConfiDrop does not compile or redeploy them.

The **TokenOps SDK already ships typed ABIs**; the frontend imports `@tokenops/sdk/fhe-airdrop`, `@tokenops/sdk/fhe-disperse`, and `@tokenops/sdk/fhe-vesting` directly. Local JSON under `abi/` is for:

- Offline reference / debugging
- Future custom scripts in `scripts/` without importing the full SDK
- Bounty documentation

## What you need vs optional

| Contract | Address (Sepolia) | Local ABI needed? |
|----------|-------------------|-------------------|
| **ConfidentialAirdrop factory** | `0xbE6A3B78B36684fFee48De77d47Bc3393F5Acd4c` | **Yes (backup)** — you provided ✓ |
| **DisperseConfidential singleton** | `0x710dD9885Cc9986EfD234E7719483147a6d8DBb4` | **Yes (backup)** — you provided ✓ |
| **ConfidentialVesting factory** | `0xA87701CE9A52D43681600583a99c85b50DbE3150` | **Yes (backup)** — factory ABI ✓ |
| **ConfidentialVesting manager** (per-user clone) | Deployed at runtime | **Yes (backup)** — manager ABI ✓ |
| **ConfidentialAirdrop clone** (per campaign) | Deployed at runtime | **Optional** — SDK exports clone ABI; address changes each campaign |
| **Disperse wallet clones** (per user) | Deterministic from `register()` | **Optional** — SDK handles via `useRegister` |
| **cZAMAMock (ERC-7984)** | `0xf2D628d2598aF4eAF94CB76a437Ff86CA78FfbFB` | **Not required** — SDK exports `erc7984OperatorAbi` for `setOperator` |

## Files

- [ConfidentialAirdropFactory.json](./abi/ConfidentialAirdropFactory.json)
- [DisperseConfidential.json](./abi/DisperseConfidential.json)
- [ConfidentialVestingFactory.json](./abi/ConfidentialVestingFactory.json)
- [ConfidentialVestingManager.json](./abi/ConfidentialVestingManager.json)
- [addresses.json](./addresses.json)

Regenerate ABIs from the installed SDK:

```bash
npm run sync-abis
```

Refresh verified Solidity from Blockscout (airdrop factory, disperse singleton, vesting factory):

```bash
npm run sync-sources
```

(run from this `contracts/` directory, after `npm install` in `frontend/` for ABIs)

## Operator approval (before funding airdrops)

Before `createAndFundConfidentialAirdrop`, the admin must call on the ERC-7984 token:

```text
setOperator(factoryAddress, deadline)  // deadline is uint48 unix timestamp
```

Use the factory address above and a far-future deadline (~year 2033).
