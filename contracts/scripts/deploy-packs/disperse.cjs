/**
 * Deploy disperse singleton. Run via deploy-confidrop-sepolia.cjs only.
 */
const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

const DISPERSE_FEE_CONFIG = {
  gasFeeEnabled: true,
  tokenFeeEnabled: true,
  defaultGasFee: 1_000_000_000_000_000n,
  defaultTokenFee: 500,
};

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const factory = await hre.ethers.getContractFactory('DisperseConfidential');
  const disperse = await factory.deploy(
    deployer.address,
    deployer.address,
    DISPERSE_FEE_CONFIG,
    0,
    0,
    0,
  );
  await disperse.waitForDeployment();

  const out = { disperseConfidential: await disperse.getAddress() };
  const outPath = path.join(__dirname, '..', '.deploy-tmp-disperse.json');
  fs.writeFileSync(outPath, JSON.stringify(out));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
