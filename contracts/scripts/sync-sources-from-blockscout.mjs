/**
 * Download verified Solidity sources from Sepolia Blockscout for TokenOps
 * deployments listed in contracts/addresses.json.
 *
 * Run from repo root (tokenops-x):
 *   node contracts/scripts/sync-sources-from-blockscout.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(__dirname, '..');
const addressesPath = path.join(contractsDir, 'addresses.json');
const outRoot = path.join(contractsDir, 'tokenops-sepolia');

const BLOCKSCOUT_V2 = 'https://eth-sepolia.blockscout.com/api/v2/smart-contracts';

const SLUGS = {
  confidentialAirdropFactory: 'confidential-airdrop-factory',
  disperseConfidential: 'disperse-confidential',
  confidentialVestingFactory: 'confidential-vesting-factory',
};

/** Verified contracts deployed alongside a factory pack (merged into the same folder). */
const LINKED_CONTRACTS = {
  confidentialVestingFactory: [
    {
      key: 'confidentialVestingManagerExtension',
      address: '0x24e015F06140dD5022bcd2C1a868C8F8F0909d02',
    },
  ],
};

function safeRelativePath(filePath) {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('..')) {
    throw new Error(`Unsafe path from explorer: ${filePath}`);
  }
  return normalized;
}

function writeSourceFile(baseDir, filePath, source) {
  const rel = safeRelativePath(filePath);
  const dest = path.join(baseDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, source.endsWith('\n') ? source : `${source}\n`);
  return rel;
}

async function fetchVerifiedContract(address) {
  const res = await fetch(`${BLOCKSCOUT_V2}/${address}`);
  if (!res.ok) {
    throw new Error(`BlockScout HTTP ${res.status} for ${address}`);
  }
  const data = await res.json();
  if (!data.is_verified || !data.source_code) {
    throw new Error(`Contract not verified or missing source: ${address}`);
  }
  return data;
}

async function mergeLinkedSources(slug, linked) {
  const outDir = path.join(outRoot, slug);
  const merged = [];

  for (const { key, address } of linked) {
    const data = await fetchVerifiedContract(address);
    let count = 0;
    if (data.file_path && data.source_code) {
      merged.push(writeSourceFile(outDir, data.file_path, data.source_code));
      count += 1;
    }
    for (const file of data.additional_sources ?? []) {
      if (!file?.file_path || !file?.source_code) continue;
      merged.push(writeSourceFile(outDir, file.file_path, file.source_code));
      count += 1;
    }
    console.log(`Merged linked ${key} (${count} files) into tokenops-sepolia/${slug}/`);
  }

  return merged;
}

async function exportContract(key, address) {
  const slug = SLUGS[key] ?? key;
  const outDir = path.join(outRoot, slug);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const data = await fetchVerifiedContract(address);
  const written = [];

  if (data.file_path && data.source_code) {
    written.push(writeSourceFile(outDir, data.file_path, data.source_code));
  } else if (data.source_code) {
    written.push(writeSourceFile(outDir, `${data.name || slug}.sol`, data.source_code));
  }

  for (const file of data.additional_sources ?? []) {
    if (!file?.file_path || !file?.source_code) continue;
    written.push(writeSourceFile(outDir, file.file_path, file.source_code));
  }

  const metadata = {
    key,
    slug,
    address,
    name: data.name,
    isVerified: data.is_verified,
    isFullyVerified: data.is_fully_verified,
    compilerVersion: data.compiler_version,
    optimizationEnabled: data.optimization_enabled,
    optimizationRuns: data.optimization_runs,
    evmVersion: data.evm_version,
    licenseType: data.license_type,
    verifiedAt: data.verified_at,
    mainFile: data.file_path ?? null,
    explorerUrl: `https://eth-sepolia.blockscout.com/address/${address}`,
    sourceFileCount: written.length,
    note:
      'Reference copy from BlockScout — TokenOps audited deployment. ConfiDrop calls these via @tokenops/sdk; we do not redeploy this bytecode.',
  };

  fs.writeFileSync(path.join(outDir, 'metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`);

  const linked = LINKED_CONTRACTS[key] ?? [];
  if (linked.length) {
    await mergeLinkedSources(slug, linked);
  }

  console.log(`Exported ${slug} (${written.length} files) → tokenops-sepolia/${slug}/`);
  return metadata;
}

async function main() {
  const addresses = JSON.parse(fs.readFileSync(addressesPath, 'utf8'));
  const tokenOps = addresses?.sepolia?.tokenOps;
  if (!tokenOps) {
    throw new Error('Missing sepolia.tokenOps in addresses.json');
  }

  fs.mkdirSync(outRoot, { recursive: true });

  const results = [];
  for (const [key, address] of Object.entries(tokenOps)) {
    if (!SLUGS[key]) continue;
    results.push(await exportContract(key, address));
  }

  const readme = `# TokenOps Sepolia sources (BlockScout backup)

Verified Solidity pulled from [Sepolia Blockscout](https://eth-sepolia.blockscout.com) for the TokenOps contracts ConfiDrop uses via \`@tokenops/sdk\`.

**These are reference copies only.** ConfiDrop does not compile or redeploy this bytecode in CI. Production calls the live addresses in \`../addresses.json\`.

| Folder | Contract | Sepolia address |
|--------|----------|-----------------|
| \`confidential-airdrop-factory/\` | ConfidentialAirdropFactory | \`${tokenOps.confidentialAirdropFactory}\` |
| \`disperse-confidential/\` | DisperseConfidential | \`${tokenOps.disperseConfidential}\` |
| \`confidential-vesting-factory/\` | ConfidentialVestingFactory (+ Manager, Extension) | \`${tokenOps.confidentialVestingFactory}\` |

Refresh after TokenOps redeploys:

\`\`\`bash
node contracts/scripts/sync-sources-from-blockscout.mjs
\`\`\`

Each subfolder includes \`metadata.json\` (compiler, verification date, explorer link) and the full verified source tree (main file + dependencies as published on BlockScout).

Last synced: ${new Date().toISOString()}
`;

  fs.writeFileSync(path.join(outRoot, 'README.md'), readme);
  console.log('Wrote tokenops-sepolia/README.md');
  console.log('Done.', results.map((r) => r.name).join(', '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
