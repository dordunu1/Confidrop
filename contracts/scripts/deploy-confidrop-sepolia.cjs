/**
 * Deploy ConfiDrop-owned TokenOps contract instances on Sepolia.
 *
 *   cd contracts && npm install
 *   cp .env.example .env   # DEPLOYER_PRIVATE_KEY = ADMIN_PRIVATE_KEY from ../contracting-server/.env
 *   npm run deploy:sepolia
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const contractsDir = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(contractsDir, '.env') });
const deploymentsPath = path.join(contractsDir, 'deployments', 'confidrop-sepolia.json');
const addressesPath = path.join(contractsDir, 'addresses.json');

const PACKS = [
  { key: 'airdrop', pack: 'confidential-airdrop-factory', script: 'deploy-packs/airdrop.cjs', tmp: '.deploy-tmp-airdrop.json' },
  { key: 'disperse', pack: 'disperse-confidential', script: 'deploy-packs/disperse.cjs', tmp: '.deploy-tmp-disperse.json' },
  { key: 'vesting', pack: 'confidential-vesting-factory', script: 'deploy-packs/vesting.cjs', tmp: '.deploy-tmp-vesting.json' },
];

function runPack({ pack, script, tmp }) {
  const tmpPath = path.join(contractsDir, 'scripts', tmp);
  console.log(`\n=== ${pack} ===`);
  execSync('npx hardhat compile', {
    cwd: contractsDir,
    env: { ...process.env, HARDHAT_SOURCE_PACK: pack },
    stdio: 'inherit',
  });
  try {
    execSync(`npx hardhat run scripts/${script} --network sepolia`, {
      cwd: contractsDir,
      env: { ...process.env, HARDHAT_SOURCE_PACK: pack },
      stdio: 'inherit',
    });
  } catch (err) {
    if (!fs.existsSync(tmpPath)) throw err;
    console.warn(
      '\nHardhat exited with an error, but deploy output exists (common on Windows + Node 25). Continuing…',
    );
  }
}

function main() {
  if (!process.env.DEPLOYER_PRIVATE_KEY?.trim()) {
    throw new Error(
      'Missing DEPLOYER_PRIVATE_KEY in contracts/.env — copy ADMIN_PRIVATE_KEY from contracting-server/.env',
    );
  }

  const deployed = {
    chainId: 11155111,
    deployedAt: new Date().toISOString(),
    note: 'Sepolia deploy output — update sepolia.tokenOps in addresses.json and frontend/src/lib/contracts.ts.',
    contracts: {},
    skipped: {},
  };

  function persistProgress() {
    fs.mkdirSync(path.dirname(deploymentsPath), { recursive: true });
    fs.writeFileSync(deploymentsPath, `${JSON.stringify(deployed, null, 2)}\n`);
    const addresses = JSON.parse(fs.readFileSync(addressesPath, 'utf8'));
    if (deployed.contracts.confidentialAirdropFactory) {
      addresses.sepolia.tokenOps.confidentialAirdropFactory =
        deployed.contracts.confidentialAirdropFactory;
    }
    if (deployed.contracts.disperseConfidential) {
      addresses.sepolia.tokenOps.disperseConfidential = deployed.contracts.disperseConfidential;
    }
    if (deployed.contracts.confidentialVestingFactory) {
      addresses.sepolia.tokenOps.confidentialVestingFactory =
        deployed.contracts.confidentialVestingFactory;
    }
    fs.writeFileSync(addressesPath, `${JSON.stringify(addresses, null, 2)}\n`);
  }

  for (const item of PACKS) {
    const tmpPath = path.join(contractsDir, 'scripts', item.tmp);
    try {
      runPack(item);
      deployed.contracts = { ...deployed.contracts, ...JSON.parse(fs.readFileSync(tmpPath, 'utf8')) };
      fs.unlinkSync(tmpPath);
      persistProgress();
    } catch (err) {
      if (!fs.existsSync(tmpPath)) {
        const message = err instanceof Error ? err.message : String(err);
        deployed.skipped[item.key] = message;
        persistProgress();
        throw err;
      }
      deployed.contracts = { ...deployed.contracts, ...JSON.parse(fs.readFileSync(tmpPath, 'utf8')) };
      fs.unlinkSync(tmpPath);
      persistProgress();
    }
  }

  console.log('\nDone.');
  console.log('Deployments →', path.relative(contractsDir, deploymentsPath));
  console.log('Update frontend/src/lib/contracts.ts tokenOps addresses to match addresses.json.');
}

main();
