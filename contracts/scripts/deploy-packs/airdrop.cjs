/**
 * Deploy airdrop cloneable + factory. Run via deploy-confidrop-sepolia.cjs only.
 */
const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

const AIRDROP_DEFAULT_GAS_FEE = 3_500_000_000_000n;

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const cloneableFactory = await hre.ethers.getContractFactory('ConfidentialAirdropCloneable');
  const cloneable = await cloneableFactory.deploy();
  await cloneable.waitForDeployment();

  const factoryFactory = await hre.ethers.getContractFactory('ConfidentialAirdropFactory');
  const factory = await factoryFactory.deploy(
    await cloneable.getAddress(),
    deployer.address,
    AIRDROP_DEFAULT_GAS_FEE,
    deployer.address,
  );
  await factory.waitForDeployment();

  const out = {
    confidentialAirdropCloneable: await cloneable.getAddress(),
    confidentialAirdropFactory: await factory.getAddress(),
  };
  const outPath = path.join(__dirname, '..', '.deploy-tmp-airdrop.json');
  fs.writeFileSync(outPath, JSON.stringify(out));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
