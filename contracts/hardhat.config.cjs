require('@fhevm/hardhat-plugin');
require('dotenv').config();

/** Which BlockScout source bundle to compile: confidential-airdrop-factory | disperse-confidential | confidential-vesting-factory */
const sourcePack = process.env.HARDHAT_SOURCE_PACK || 'confidential-airdrop-factory';

function normalizePrivateKey(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return [trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`];
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: '0.8.27',
    settings: {
      optimizer: { enabled: true, runs: 800 },
      evmVersion: 'cancun',
    },
  },
  paths: {
    sources: `./tokenops-sepolia/${sourcePack}`,
    cache: `./cache/${sourcePack}`,
    artifacts: `./artifacts/${sourcePack}`,
  },
  networks: {
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com',
      chainId: 11155111,
      accounts: normalizePrivateKey(process.env.DEPLOYER_PRIVATE_KEY),
    },
  },
};
