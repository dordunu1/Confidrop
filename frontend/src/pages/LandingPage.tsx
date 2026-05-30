import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  GiftIcon,
  Sent02Icon,
  Tick02Icon,
  TimeScheduleIcon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/components/ui/Button';

export function LandingPage() {
  return (
    <div className="min-h-[100dvh] bg-[var(--color-bg-light)]">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
        <span className="font-[family-name:var(--font-heading)] text-lg font-semibold">ConfiDrop</span>
        <Link to="/airdrop">
          <Button variant="secondary" size="sm">
            Open app
          </Button>
        </Link>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        <section className="hero-gradient p-8 sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            TokenOps SDK · Zama Protocol · ERC-7984
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-semibold sm:text-4xl">
            Confidential airdrops & bulk payouts that feel effortless
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Distribute confidential tokens—cTokens / ERC-7984  to investors, teams, and communities without exposing individual allocation sizes on-chain.
            Recipients verify and decrypt only their own amount.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/airdrop">
              <Button variant="secondary" className="gap-2">
                Launch airdrop
                <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
              </Button>
            </Link>
            <Link to="/disperse">
              <Button variant="secondary" className="gap-2">
                Bulk disperse
                <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
              </Button>
            </Link>
            <Link to="/vesting">
              <Button variant="secondary" className="gap-2">
                Launch vesting
                <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
              </Button>
            </Link>
          </div>
        </section>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article className="landing-feature-card">
            <HugeiconsIcon icon={GiftIcon} size={32} className="text-[var(--color-primary)]" />
            <h2 className="mt-4 text-lg font-semibold">Confidential airdrop</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Set factory operator, fund your campaign, and share claim links with recipients.
            </p>
            <Link
              to="/airdrop"
              className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Airdrop wizard
              <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </article>

          <article className="landing-feature-card">
            <HugeiconsIcon icon={Sent02Icon} size={32} className="text-[var(--color-primary)]" />
            <h2 className="mt-4 text-lg font-semibold">Confidential disperse</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Bulk payout any registry confidential token to many wallets in one encrypted
              transaction.
            </p>
            <Link
              to="/disperse"
              className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Disperse wizard
              <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </article>

          <article className="landing-feature-card">
            <HugeiconsIcon icon={TimeScheduleIcon} size={32} className="text-[var(--color-primary)]" />
            <h2 className="mt-4 text-lg font-semibold">Confidential vesting</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Deploy a manager, schedule encrypted team or investor unlocks, and let recipients
              claim over time.
            </p>
            <Link
              to="/vesting"
              className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Vesting wizard
              <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </article>

          <article className="landing-feature-card sm:col-span-2 lg:col-span-1">
            <HugeiconsIcon icon={Tick02Icon} size={32} className="text-[var(--color-primary)]" />
            <h2 className="mt-4 text-lg font-semibold">Claim & decrypt</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Recipients open their campaign link, find their allocation, decrypt the confidential
              amount, and claim tokens to their wallet.
            </p>
            <Link
              to="/claim"
              className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Airdrop & vesting claim
              <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </article>
        </div>
      </div>
    </div>
  );
}
