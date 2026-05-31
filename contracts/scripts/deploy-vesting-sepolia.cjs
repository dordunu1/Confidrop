/**
 * Deploy vesting pack only (extension + manager + factory). Use after a partial deploy:sepolia.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const contractsDir = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(contractsDir, '.env') });

const deploymentsPath = path.join(contractsDir, 'deployments', 'confidrop-sepolia.json');
const addressesPath = path.join(contractsDir, 'addresses.json');
const pack = 'confidential-vesting-factory';
const script = 'deploy-packs/vesting.cjs';
const tmpPath = path.join(__dirname, '.deploy-tmp-vesting.json');

const finalizeOnly = process.argv.includes('--finalize-only');

if (!finalizeOnly && !process.env.DEPLOYER_PRIVATE_KEY?.trim()) {
  throw new Error('Missing DEPLOYER_PRIVATE_KEY in contracts/.env');
}

if (!finalizeOnly) {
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
      '\nHardhat exited with an error, but deploy output exists (common on Windows + Node 25). Finalizing addresses…',
    );
  }
}

if (!fs.existsSync(tmpPath)) {
  throw new Error(`Missing ${path.basename(tmpPath)} — deploy did not finish.`);
}

const vesting = JSON.parse(fs.readFileSync(tmpPath, 'utf8'));
fs.unlinkSync(tmpPath);

const deployed = fs.existsSync(deploymentsPath)
  ? JSON.parse(fs.readFileSync(deploymentsPath, 'utf8'))
  : { chainId: 11155111, contracts: {}, skipped: {} };

deployed.deployedAt = new Date().toISOString();
deployed.contracts = { ...deployed.contracts, ...vesting };
delete deployed.skipped?.vesting;

fs.mkdirSync(path.dirname(deploymentsPath), { recursive: true });
fs.writeFileSync(deploymentsPath, `${JSON.stringify(deployed, null, 2)}\n`);

const addresses = JSON.parse(fs.readFileSync(addressesPath, 'utf8'));
if (vesting.confidentialVestingFactory) {
  addresses.sepolia.tokenOps.confidentialVestingFactory = vesting.confidentialVestingFactory;
}
fs.writeFileSync(addressesPath, `${JSON.stringify(addresses, null, 2)}\n`);

console.log('\nVesting deployed:', JSON.stringify(vesting, null, 2));
