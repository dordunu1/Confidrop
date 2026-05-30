/**
 * Export TokenOps contract ABIs from @tokenops/sdk (installed under frontend/)
 * into contracts/abi/*.json for reviewers and offline tooling.
 *
 * Run from repo root (tokenops-x):
 *   node contracts/scripts/sync-abis-from-sdk.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(__dirname, '..');
const abiDir = path.join(contractsDir, 'abi');
const sdkRoot = path.resolve(contractsDir, '../frontend/node_modules/@tokenops/sdk/dist');

const exports = [
  {
    out: 'ConfidentialAirdropFactory.json',
    importPath: path.join(sdkRoot, 'fhe-airdrop/index.js'),
    exportName: 'confidentialAirdropFactoryAbi',
  },
  {
    out: 'DisperseConfidential.json',
    importPath: path.join(sdkRoot, 'fhe-disperse/index.js'),
    exportName: 'disperseConfidentialAbi',
  },
  {
    out: 'ConfidentialVestingFactory.json',
    importPath: path.join(sdkRoot, 'fhe-vesting/index.js'),
    exportName: 'confidentialVestingFactoryAbi',
  },
  {
    out: 'ConfidentialVestingManager.json',
    importPath: path.join(sdkRoot, 'fhe-vesting/index.js'),
    exportName: 'confidentialVestingManagerAbi',
  },
];

async function main() {
  if (!fs.existsSync(sdkRoot)) {
    console.error('Missing @tokenops/sdk. Run: cd frontend && npm install');
    process.exit(1);
  }
  fs.mkdirSync(abiDir, { recursive: true });

  for (const { out, importPath, exportName } of exports) {
    const mod = await import(pathToFileURL(importPath).href);
    const abi = mod[exportName];
    if (!abi) {
      console.error(`Export "${exportName}" not found in ${importPath}`);
      process.exit(1);
    }
    const dest = path.join(abiDir, out);
    fs.writeFileSync(dest, JSON.stringify(abi, null, 2) + '\n');
    console.log('Wrote', path.relative(contractsDir, dest));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
