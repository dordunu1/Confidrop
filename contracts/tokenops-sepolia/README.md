# TokenOps Sepolia sources (BlockScout backup)

Verified Solidity pulled from [Sepolia Blockscout](https://eth-sepolia.blockscout.com) for the TokenOps contracts ConfiDrop uses via `@tokenops/sdk`.

**These are reference copies only.** ConfiDrop does not compile or redeploy this bytecode in CI. Production calls the live addresses in `../addresses.json`.

| Folder | Contract | Sepolia address |
|--------|----------|-----------------|
| `confidential-airdrop-factory/` | ConfidentialAirdropFactory | `0xbE6A3B78B36684fFee48De77d47Bc3393F5Acd4c` |
| `disperse-confidential/` | DisperseConfidential | `0x710dD9885Cc9986EfD234E7719483147a6d8DBb4` |
| `confidential-vesting-factory/` | ConfidentialVestingFactory | `0xA87701CE9A52D43681600583a99c85b50DbE3150` |

Refresh after TokenOps redeploys:

```bash
node contracts/scripts/sync-sources-from-blockscout.mjs
```

Each subfolder includes `metadata.json` (compiler, verification date, explorer link) and the full verified source tree (main file + dependencies as published on BlockScout).

Last synced: 2026-05-31T12:44:41.649Z
