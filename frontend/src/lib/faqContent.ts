export type FaqCategory =
  | 'Getting started'
  | 'Privacy'
  | 'Airdrop'
  | 'Disperse'
  | 'Vesting'
  | 'Claims'
  | 'Tokens';

export type FaqItem = {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
};

export const FAQ_CATEGORY_ORDER: FaqCategory[] = [
  'Getting started',
  'Privacy',
  'Airdrop',
  'Disperse',
  'Vesting',
  'Claims',
  'Tokens',
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'network',
    category: 'Getting started',
    question: 'Which network does ConfiDrop use?',
    answer:
      'ConfiDrop runs on Ethereum Sepolia (chain ID 11155111). Connect a wallet on Sepolia to create programs, claim allocations, or use Shield and Unshield.',
  },
  {
    id: 'roles',
    category: 'Getting started',
    question: 'What is the difference between Admin and Recipient mode?',
    answer:
      'Admin mode is for operators who deploy campaigns — Airdrop, Disperse, Vesting, History, and Withdraw. Recipient mode is for people claiming allocations via Claim and History. Pick a role when you launch the app; opening a claim link (`/claim?airdrop=0x…`) switches you to Recipient automatically.',
  },
  {
    id: 'observer',
    category: 'Getting started',
    question: 'What is Observer mode?',
    answer:
      'Observer mode (`/observer`) is a public dashboard with no wallet required. It lists indexed airdrop campaigns and a live activity feed: airdrop claims with masked wallets and encrypted amounts, plus confidential disperse payouts with wallet counts and total sent. Vesting schedules are not shown. Transaction hashes link to Sepolia explorers.',
  },
  {
    id: 'private-vs-public',
    category: 'Privacy',
    question: 'What stays private vs public on-chain?',
    answer:
      'Allocation amounts are encrypted with Zama FHE (ERC-7984). Recipients decrypt only their own balance after signing with their wallet. Recipient addresses, campaign metadata, claim timestamps, and transaction hashes are public. The Supabase registry stores encrypted handles and proofs — never cleartext amounts.',
  },
  {
    id: 'vesting-privacy',
    category: 'Privacy',
    question: 'Are vesting schedule terms (cliff, duration) encrypted?',
    answer:
      'No — only vesting amounts are confidential. Schedule terms such as cliff, duration, start/end times, initial unlock %, and recipient address are stored on-chain in cleartext and readable via `getVestingInfo`. Observers can see that a vest exists and its rules, but not how many tokens unless the holder reveals.',
  },
  {
    id: 'airdrop-flow',
    category: 'Airdrop',
    question: 'How do I run a confidential airdrop?',
    answer:
      'Use the five-step wizard: approve the factory as operator, create and fund a campaign clone, load recipients (address + amount), issue claim authorizations via the contracting server, then share one campaign link. Decrypt your confidential balance first so the app can verify you hold enough tokens to fund and allocate.',
  },
  {
    id: 'airdrop-issuing',
    category: 'Airdrop',
    question: 'Why does issuing run on a backend server?',
    answer:
      'Each recipient needs an FHE-encrypted allocation and an EIP-712 claim authorization. The contracting server encrypts and signs per recipient with the claim admin key — your browser wallet is not prompted for every row. Production setups often use your wallet to deploy and fund while the backend key authorizes claims.',
  },
  {
    id: 'airdrop-limit',
    category: 'Airdrop',
    question: 'Is there a recipient limit for airdrops?',
    answer:
      'ConfiDrop does not cap airdrop list size in the app. Issuing runs as a server job with progress tracking. Your campaign must be funded to cover the total of all recipient amounts before you issue.',
  },
  {
    id: 'disperse-vs-airdrop',
    category: 'Disperse',
    question: 'How is Disperse different from an airdrop?',
    answer:
      'Disperse sends encrypted payouts in one on-chain transaction — recipients receive tokens immediately with no separate reveal-and-claim step or shared claim link. Airdrops store encrypted authorizations in the registry; recipients connect, reveal, and claim later within a claim window.',
  },
  {
    id: 'disperse-caps',
    category: 'Disperse',
    question: 'How many recipients can I disperse per transaction?',
    answer:
      'ConfiDrop enforces batch caps per mode: Wallet (gas fee) — 30 recipients; Direct (gas fee) — 20 recipients; Wallet (token fee) — 5 recipients. Split larger lists across multiple transactions or pick another mode.',
  },
  {
    id: 'disperse-fees',
    category: 'Disperse',
    question: 'What fees apply to disperse?',
    answer:
      'Wallet and Direct modes charge a protocol fee in Sepolia ETH (typically per recipient) plus network gas. Wallet (token fee) mode charges a BPS fee in the same confidential token on encrypted subtotals — no ETH protocol fee on the disperse tx itself, but you still pay network gas in ETH.',
  },
  {
    id: 'vesting-flow',
    category: 'Vesting',
    question: 'How does confidential vesting work?',
    answer:
      'Deploy a vesting manager for your token, approve it as operator, then create schedules in single or batch mode. Total allocations are encrypted on-chain; schedule metadata is indexed in Supabase so recipients can look up their vest. Recipients reveal and claim unlocked portions over time according to cliff, duration, and release interval.',
  },
  {
    id: 'claim-airdrop',
    category: 'Claims',
    question: 'How does a recipient claim an airdrop?',
    answer:
      'Open the shared campaign link, connect the wallet that was allocated, and select the campaign. Tap Reveal to decrypt your allocation via the Zama relayer, then Claim to submit on-chain. Tokens arrive as confidential ERC-7984 balance. You must use the allocated wallet while the claim window is open.',
  },
  {
    id: 'claim-vesting',
    category: 'Claims',
    question: 'Can I claim vesting in the same place as airdrops?',
    answer:
      'Yes. The Claim page has Airdrop and Vesting tabs. For vesting, connect the wallet assigned to the schedule. The flow matches airdrop privacy: reveal encrypted amounts, then claim what has unlocked based on cliff, duration, and release interval.',
  },
  {
    id: 'shield-unshield',
    category: 'Tokens',
    question: 'What do Shield, Unshield, and Decrypt do?',
    answer:
      'Shield wraps public Sepolia ERC-20 into confidential ERC-7984 tokens. Unshield burns confidential tokens, fetches a decryption proof via the relayer, then finalizes to receive public ERC-20 back. Decrypt reveals your ERC-7984 balance for any token via EIP-712 — use it before funding airdrops or disperse to confirm holdings.',
  },
  {
    id: 'withdraw',
    category: 'Airdrop',
    question: 'Can admins recover unclaimed airdrop tokens?',
    answer:
      'Yes. After the claim window closes, use Withdraw to pull remaining confidential tokens from a campaign clone to your operator wallet. You can also extend the claim window while it is still open. Both actions are signed by the contracting server with the claim admin key.',
  },
];

export function faqItemsByCategory(): Record<FaqCategory, FaqItem[]> {
  const grouped = Object.fromEntries(
    FAQ_CATEGORY_ORDER.map((category) => [category, [] as FaqItem[]]),
  ) as Record<FaqCategory, FaqItem[]>;

  for (const item of FAQ_ITEMS) {
    grouped[item.category].push(item);
  }

  return grouped;
}
