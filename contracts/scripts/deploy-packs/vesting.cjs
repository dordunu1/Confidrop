/**
 * Deploy vesting extension + manager + factory. Run via deploy-confidrop-sepolia.cjs only.
 */
const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

const VESTING_DEFAULTS = {
  defaultGasFee: 3_500_000_000_000n,
  defaultTokenFee: 500n,
  defaultFeeType: 0,
};

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  const extensionFactory = await hre.ethers.getContractFactory('ConfidentialVestingManagerExtension');
  const extension = await extensionFactory.deploy();
  await extension.waitForDeployment();

  const managerFactory = await hre.ethers.getContractFactory('ConfidentialVestingManager');
  const manager = await managerFactory.deploy(await extension.getAddress());
  await manager.waitForDeployment();

  const factoryFactory = await hre.ethers.getContractFactory('ConfidentialVestingFactory');
  const factory = await factoryFactory.deploy(
    await manager.getAddress(),
    deployer.address,
    deployer.address,
    VESTING_DEFAULTS.defaultGasFee,
    VESTING_DEFAULTS.defaultTokenFee,
    VESTING_DEFAULTS.defaultFeeType,
  );
  await factory.waitForDeployment();

  const out = {
    confidentialVestingManagerExtension: await extension.getAddress(),
    confidentialVestingManager: await manager.getAddress(),
    confidentialVestingFactory: await factory.getAddress(),
  };
  const outPath = path.join(__dirname, '..', '.deploy-tmp-vesting.json');
  fs.writeFileSync(outPath, JSON.stringify(out));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
