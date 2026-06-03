import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  GiftIcon,
  Sent02Icon,
  Shield01Icon,
  Tick02Icon,
  TimeScheduleIcon,
  ViewOffIcon,
} from '@hugeicons/core-free-icons';
import { RolePickerModal } from '@/components/layout/RolePickerModal';
import { Button } from '@/components/ui/Button';
import { homePathForRole } from '@/lib/appRole';
import { useAppRole } from '@/providers/AppRoleProvider';
import { useNavigate } from 'react-router-dom';

const WHY_POINTS = [
  {
    title: 'Allocations stay private',
    body: 'Standard airdrops put every recipient amount on a public ledger. ConfiDrop uses confidential ERC-7984 balances so observers cannot map who received how much.',
  },
  {
    title: 'Recipients stay in control',
    body: 'Each person decrypts only their own allocation with their wallet. No shared spreadsheet of salaries, investor tranches, or grant sizes leaking on-chain.',
  },
  {
    title: 'Compliance-friendly distribution',
    body: 'Teams, DAOs, and funds can run real programs on Sepolia today—airdrops, vesting, and bulk disperse—without turning treasury movements into a transparency parade.',
  },
] as const;

const HOW_STEPS = [
  {
    step: '01',
    title: 'Pick a confidential token',
    body: 'Choose a mock cToken from the Sepolia registry (cUSDT, cUSDC, cZAMA, and more), shield if needed, and decrypt your balance before funding.',
  },
  {
    step: '02',
    title: 'Launch your program',
    body: 'Run the airdrop, vesting, or disperse wizard. Amounts are encrypted for FHE before they hit the chain; large airdrops can issue claims via backend to skip dozens of signatures.',
  },
  {
    step: '03',
    title: 'Share & claim',
    body: 'Send one campaign link. Recipients connect, verify eligibility, decrypt their allocation, and claim confidential tokens to their wallet.',
  },
] as const;

export function LandingPage() {
  const navigate = useNavigate();
  const { role, enterAsIssuer, enterAsRecipient, selectRole } = useAppRole();
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleOpenApp = () => {
    if (role) {
      navigate(homePathForRole(role));
      return;
    }
    setPickerOpen(true);
  };

  const handlePickerSelect = (next: 'issuer' | 'recipient') => {
    setPickerOpen(false);
    selectRole(next);
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--color-bg-light)]">
      {pickerOpen ? (
        <RolePickerModal onSelect={handlePickerSelect} onClose={() => setPickerOpen(false)} />
      ) : null}

      <header className="mx-auto max-w-4xl px-4 py-4">
        <span className="font-[family-name:var(--font-heading)] text-lg font-semibold">ConfiDrop</span>
      </header>

      <div className="mx-auto max-w-4xl px-4 pb-16 pt-4 sm:pb-20 sm:pt-8">
        <section className="hero-gradient p-8 sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            TokenOps SDK · Zama Protocol · ERC-7984
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-semibold sm:text-4xl">
            Confidential airdrops & bulk payouts that feel effortless
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Distribute confidential tokens to investors, teams, and communities without exposing
            individual allocation sizes on-chain. Recipients verify and decrypt only their own
            amount.
          </p>
          <div className="mt-8">
            <Button className="gap-2" onClick={handleOpenApp}>
              Open ConfiDrop
              <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
            </Button>
            <p className="mt-3 max-w-md text-xs text-[var(--color-text-secondary)]">
              Admin mode for airdrops, disperse, and vesting — or claim as a recipient. You&apos;ll
              pick your path on the next step.
            </p>
          </div>
        </section>

        <section className="mt-14 sm:mt-16">
          <div className="flex items-start gap-3">
            <HugeiconsIcon
              icon={ViewOffIcon}
              size={28}
              className="mt-0.5 shrink-0 text-[var(--color-primary)]"
            />
            <div>
              <h2 className="text-xl font-semibold sm:text-2xl">Why confidentiality matters</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Public blockchains are brilliant for settlement—and brutal for privacy. When you
                airdrop or vest with ordinary tokens, the world sees every wallet and every size.
                ConfiDrop is built for the opposite: encrypted amounts, selective disclosure, and
                workflows that still feel like a normal Web3 app.
              </p>
            </div>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-3">
            {WHY_POINTS.map((item) => (
              <li key={item.title} className="landing-feature-card">
                <h3 className="text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14 sm:mt-16">
          <h2 className="text-xl font-semibold sm:text-2xl">What you can run today</h2>
          <p className="mt-2 max-w-2xl text-sm text-[var(--color-text-secondary)]">
            Three TokenOps flows on Sepolia, wired to the latest confidential contracts and the
            public mock token registry—pick a pair and go.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article className="landing-feature-card">
              <HugeiconsIcon icon={GiftIcon} size={32} className="text-[var(--color-primary)]" />
              <h3 className="mt-4 text-lg font-semibold">Confidential airdrop</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Set factory operator, fund your campaign, and share claim links with recipients.
              </p>
              <button
                type="button"
                onClick={() => enterAsIssuer('/airdrop')}
                className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
              >
                Airdrop wizard
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </button>
            </article>

            <article className="landing-feature-card">
              <HugeiconsIcon icon={Sent02Icon} size={32} className="text-[var(--color-primary)]" />
              <h3 className="mt-4 text-lg font-semibold">Confidential disperse</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Bulk payout any registry confidential token to many wallets in one encrypted
                transaction.
              </p>
              <button
                type="button"
                onClick={() => enterAsIssuer('/disperse')}
                className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
              >
                Disperse wizard
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </button>
            </article>

            <article className="landing-feature-card">
              <HugeiconsIcon
                icon={TimeScheduleIcon}
                size={32}
                className="text-[var(--color-primary)]"
              />
              <h3 className="mt-4 text-lg font-semibold">Confidential vesting</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Deploy a manager, schedule encrypted team or investor unlocks, and let recipients
                claim over time.
              </p>
              <button
                type="button"
                onClick={() => enterAsIssuer('/vesting')}
                className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
              >
                Vesting wizard
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </button>
            </article>

            <article className="landing-feature-card sm:col-span-2 lg:col-span-1">
              <HugeiconsIcon icon={Tick02Icon} size={32} className="text-[var(--color-primary)]" />
              <h3 className="mt-4 text-lg font-semibold">Claim & decrypt</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Recipients open their campaign link, find their allocation, decrypt the confidential
                amount, and claim tokens to their wallet.
              </p>
              <button
                type="button"
                onClick={() => enterAsRecipient('/claim')}
                className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
              >
                Airdrop & vesting claim
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
              </button>
            </article>
          </div>
        </section>

        <section className="mt-14 sm:mt-16">
          <h2 className="text-xl font-semibold sm:text-2xl">How it works</h2>
          <ol className="mt-8 space-y-4">
            {HOW_STEPS.map((item) => (
              <li
                key={item.step}
                className="landing-feature-card flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6"
              >
                <span className="font-[family-name:var(--font-heading)] text-3xl font-semibold tabular-nums text-[var(--color-primary)]">
                  {item.step}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {item.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14 sm:mt-16 landing-feature-card">
          <div className="flex items-start gap-3">
            <HugeiconsIcon
              icon={Shield01Icon}
              size={28}
              className="mt-0.5 shrink-0 text-[var(--color-primary)]"
            />
            <div>
              <h2 className="text-xl font-semibold sm:text-2xl">Powered by TokenOps & Zama FHE</h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                ConfiDrop is a thin, opinionated UI on the TokenOps SDK—airdrop factory, vesting
                manager, and disperse contracts on Sepolia, plus EIP-712 gated claims and encrypted
                handles from the Zama stack. The integration is deliberately boring in the best way:
                connect wallet, decrypt balance, confirm once, done.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                For airdrops with more than five recipients, claim issuing can hand off to a small
                backend (as TokenOps recommends) so admins are not clicking through MetaMask for
                every row—while recipients still claim in the browser with their own keys.
              </p>
            </div>
          </div>
        </section>

        <section className="hero-gradient mt-14 p-8 text-center sm:mt-16 sm:p-10">
          <h2 className="text-xl font-semibold sm:text-2xl">Ready to try a confidential drop?</h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-[var(--color-text-secondary)]">
            Start on Sepolia with mock cTokens from the registry, shield test funds, and run your
            first private distribution in minutes.
          </p>
        </section>
      </div>
    </div>
  );
}
