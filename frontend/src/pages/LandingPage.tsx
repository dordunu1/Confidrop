import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  GiftIcon,
  Sent02Icon,
  Shield01Icon,
  Tick02Icon,
  TimeScheduleIcon,
  ViewIcon,
  ViewOffIcon,
} from '@hugeicons/core-free-icons';
import { RolePickerModal } from '@/components/layout/RolePickerModal';
import { LandingAdminPreview } from '@/components/landing/LandingAdminPreview';
import { Button } from '@/components/ui/Button';
import { homePathForRole } from '@/lib/appRole';
import { useAppRole } from '@/providers/AppRoleProvider';
import { Link, useNavigate, useLocation } from 'react-router-dom';

/** Offset for sticky landing nav when scrolling to anchored sections. */
const LANDING_NAV_SCROLL_OFFSET = 88;

const LANDING_FOOTER_NAV = [
  {
    title: 'Admin',
    links: [
      { label: 'Airdrop', to: '/airdrop' },
      { label: 'Disperse', to: '/disperse' },
      { label: 'Vesting', to: '/vesting' },
      { label: 'History', to: '/history' },
      { label: 'Withdraw', to: '/withdraw' },
    ],
  },
  {
    title: 'Recipient',
    links: [
      { label: 'Claim', to: '/claim' },
      { label: 'History', to: '/history' },
    ],
  },
  {
    title: 'Tokens',
    links: [
      { label: 'Shield', to: '/shield' },
      { label: 'Unshield', to: '/unshield' },
      { label: 'Decrypt', to: '/decrypt' },
    ],
  },
  {
    title: 'Explore',
    links: [
      { label: 'Observer mode', to: '/observer' },
      { label: 'How it works', to: '#how-it-works' },
    ],
  },
] as const;

const PROOF_POINTS = [
  {
    value: 'ERC-7984',
    label: 'confidential token flows',
  },
  {
    value: '1 link',
    label: 'for private recipient claims',
  },
  {
    value: '0 leaks',
    label: 'of allocation amounts on-chain',
  },
] as const;

const AVATAR_STACK = [
  { label: 'Ava', tone: 'amber' },
  { label: 'Noah', tone: 'violet' },
  { label: 'Mia', tone: 'blue' },
  { label: 'Kai', tone: 'green' },
  { label: '+128', tone: 'dark' },
] as const;

const PRIVACY_JOURNEY = [
  {
    label: 'Recipient list',
    detail: 'teams, investors, contributors',
  },
  {
    label: 'Encrypted amounts',
    detail: 'sealed before settlement',
  },
  {
    label: 'Private claim link',
    detail: 'one link, individual reveal',
  },
] as const;

const DISTRIBUTION_RECIPIENTS = ['Wallet A', 'Wallet B', 'Wallet C'] as const;

const USE_CASES = [
  {
    title: 'Team grants',
    body: 'Reward contributors without exposing internal compensation signals.',
  },
  {
    title: 'Investor vesting',
    body: 'Schedule unlocks while keeping allocation sizes out of public view.',
  },
  {
    title: 'DAO rewards',
    body: 'Distribute incentives without turning treasury ops into a leaderboard.',
  },
  {
    title: 'Community drops',
    body: 'Run public campaigns where each wallet sees only its own claim.',
  },
] as const;

const FLOW_CARDS = [
  {
    icon: GiftIcon,
    title: 'Confidential airdrops',
    body: 'Fund a clone, issue encrypted claim authorizations, and share one polished claim link.',
    action: 'Open airdrop wizard',
    onClick: 'airdrop',
    illustration: '/illustrations/confidrop-airdrop-token-gift.webp',
  },
  {
    icon: Sent02Icon,
    title: 'Bulk private disperse',
    body: 'Send encrypted cToken payouts to many wallets without broadcasting payment sizes.',
    action: 'Open disperse',
    onClick: 'disperse',
    illustration: '/illustrations/confidrop-landing-sealed-token-drop.webp',
  },
  {
    icon: TimeScheduleIcon,
    title: 'Private vesting',
    body: 'Create team or investor schedules where unlock amounts stay confidential by default.',
    action: 'Open vesting',
    onClick: 'vesting',
    illustration: '/illustrations/confidrop-vesting-unlock-timeline.webp',
  },
  {
    icon: Tick02Icon,
    title: 'Recipient claim room',
    body: 'Let each recipient connect, verify, decrypt their own amount, and claim in one flow.',
    action: 'Claim as recipient',
    onClick: 'claim',
    illustration: '/illustrations/confidrop-claim-wallet-sealed-token.webp',
  },
] as const;

const HOW_STEPS = [
  {
    step: '01',
    title: 'Choose the confidential asset',
    body: 'Select a Sepolia cToken pair, shield public test funds if needed, and confirm the private balance before funding.',
  },
  {
    step: '02',
    title: 'Compose the distribution',
    body: 'Upload recipients, define vesting or payout rules, and let the UI turn sensitive amounts into encrypted handles.',
  },
  {
    step: '03',
    title: 'Share the private claim path',
    body: 'Recipients open one link, prove wallet ownership, decrypt only their own allocation, and claim privately.',
  },
] as const;

const TRUST_BADGES = ['TokenOps SDK', 'Zama Protocol', 'ERC-7984'] as const;

const revealDelayStyle = (index: number) => ({ '--reveal-index': index } as CSSProperties);

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, enterAsIssuer, enterAsRecipient, selectRole } = useAppRole();
  const [pickerOpen, setPickerOpen] = useState(false);
  const howItWorksRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const revealItems = Array.from(document.querySelectorAll<HTMLElement>('.landing-reveal'));
    if (!revealItems.length) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealItems.forEach((item) => item.classList.add('landing-reveal--visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('landing-reveal--visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.16 },
    );

    revealItems.forEach((item) => observer.observe(item));

    return () => observer.disconnect();
  }, []);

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

  const scrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  const scrollToHowItWorks = () => {
    const target = howItWorksRef.current;
    if (!target) return;
    const top =
      window.scrollY + target.getBoundingClientRect().top - LANDING_NAV_SCROLL_OFFSET;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'smooth' });
  };

  const handleBrandClick = () => {
    if (location.pathname === '/') {
      scrollToTop();
      return;
    }
    navigate('/');
  };

  return (
    <div className="landing-page-shell min-h-[100dvh]">
      {pickerOpen ? (
        <RolePickerModal onSelect={handlePickerSelect} onClose={() => setPickerOpen(false)} />
      ) : null}

      <main className="landing-main">
        <div className="landing-zone landing-zone--intro">
          <div className="landing-top">
            <header className="landing-nav landing-nav--float glass-card">
              <div className="landing-nav__inner">
                <button
                  type="button"
                  onClick={handleBrandClick}
                  className="landing-brand"
                  aria-label="ConfiDrop home"
                >
                  <span className="landing-brand__mark" aria-hidden="true" />
                  <span>ConfiDrop</span>
                </button>
                <div className="landing-nav__center">
                  <button
                    type="button"
                    className="landing-nav__how-chip"
                    onClick={scrollToHowItWorks}
                  >
                    How it works
                  </button>
                </div>
                <div className="landing-nav__actions">
                  <Button
                    className="landing-nav__open-btn gap-2"
                    onClick={handleOpenApp}
                    aria-label="Open ConfiDrop"
                  >
                    <span className="landing-nav__open-label landing-nav__open-label--full">
                      Open ConfiDrop
                    </span>
                    <span className="landing-nav__open-label landing-nav__open-label--short">
                      Open
                    </span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={20} />
                  </Button>
                </div>
              </div>
            </header>
          </div>

          <div className="landing-zone__inner">
            <section
              id="landing-hero"
              className="landing-hero landing-hero--centered landing-reveal landing-reveal--hero"
            >
              <p className="landing-kicker">ConfiDrop · private allocations</p>
              <h1>
                <span className="landing-hero__line">Distribute tokens,</span>
                <span className="landing-hero__line landing-hero__line--accent">
                  keep the allocations private.
                </span>
              </h1>
              <p className="landing-hero__lead">
                Airdrops, vesting, and bulk payouts for teams and treasuries — each wallet decrypts
                only its allocation while settlement stays verifiable onchain.
              </p>
              <div className="landing-hero__actions landing-cta-buttons">
                <Button className="gap-2" onClick={handleOpenApp}>
                  Launch app
                  <HugeiconsIcon icon={ArrowRight01Icon} size={20} />
                </Button>
                <Button
                  variant="secondary"
                  className="gap-2"
                  onClick={() => navigate('/observer')}
                >
                  <HugeiconsIcon icon={ViewIcon} size={20} />
                  I&apos;m an observer
                </Button>
              </div>
              <div className="landing-trust-row" aria-label="Built with">
                {TRUST_BADGES.map((badge) => (
                  <span key={badge} className="landing-trust-row__item">
                    {badge}
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div className="landing-zone landing-zone--story">
          <div className="landing-zone__inner">
            <section className="landing-product-preview landing-reveal" aria-label="ConfiDrop app preview">
              <div className="landing-section__header landing-section__header--center">
                <p className="landing-kicker">The app</p>
                <h2>See ConfiDrop in action.</h2>
                <p>
                  Airdrops, vesting, bulk disperse, and recipient claims — wired on Sepolia with
                  encrypted allocation amounts.
                </p>
              </div>
              <div className="landing-hero__visual" aria-hidden>
                <LandingAdminPreview />
              </div>
            </section>

            <section
              ref={howItWorksRef}
              id="how-it-works"
              className="landing-section landing-timeline-section landing-reveal"
              aria-label="How ConfiDrop works"
            >
              <div className="landing-section__header landing-section__header--center">
                <p className="landing-kicker">How it works</p>
                <h2>From confidential asset to claim-ready campaign.</h2>
                <p>
                  Three steps on Sepolia — choose the confidential asset, compose encrypted
                  allocations, then share a private claim path with recipients.
                </p>
              </div>
              <ol className="landing-timeline">
                {HOW_STEPS.map((item, index) => (
                  <li key={item.step} className="landing-reveal-child" style={revealDelayStyle(index)}>
                    <span>{item.step}</span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section
              className="landing-proof-strip landing-reveal landing-reveal--group"
              aria-label="ConfiDrop highlights"
            >
              {PROOF_POINTS.map((item, index) => (
                <div key={item.value} className="landing-reveal-child" style={revealDelayStyle(index)}>
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </div>
              ))}
            </section>

            <div className="landing-avatar-proof landing-avatar-proof--section landing-reveal" aria-label="Recipient privacy proof">
              <div className="landing-avatar-stack">
                {AVATAR_STACK.map((avatar) => (
                  <span
                    key={avatar.label}
                    className={`landing-avatar landing-avatar--${avatar.tone}`}
                    aria-hidden
                  >
                    {avatar.label.slice(0, 2)}
                  </span>
                ))}
              </div>
              <p>
                Built for recipient-heavy campaigns where people should feel included, not exposed.
              </p>
            </div>

        <section className="landing-allocation-map landing-reveal" aria-label="Private allocation flow">
          <div className="landing-section__header">
            <p className="landing-kicker">Allocation map</p>
            <h2>One funded wallet. Many private outcomes.</h2>
            <p>
              ConfiDrop turns a public treasury action into recipient-specific encrypted claims, so
              the campaign is easy to operate without revealing every allocation.
            </p>
          </div>
          <div className="landing-allocation-visual" aria-hidden>
            <div className="landing-allocation-node landing-allocation-node--treasury">
              <span>Treasury wallet</span>
              <strong>500,000 cUSDT</strong>
            </div>
            <div className="landing-allocation-hub">
              <span className="landing-brand__mark" aria-hidden="true" />
              <strong>ConfiDrop</strong>
            </div>
            <div className="landing-allocation-wallets">
              {DISTRIBUTION_RECIPIENTS.map((wallet) => (
                <div key={wallet} className="landing-allocation-node">
                  <span>{wallet}</span>
                  <strong>••••••••</strong>
                  <small>Encrypted allocation</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-privacy-journey landing-reveal" aria-label="Privacy journey">
          <div className="landing-section__header">
            <p className="landing-kicker">Privacy journey</p>
            <h2>From recipient list to private claim in three calm steps.</h2>
          </div>
          <ol className="landing-journey-track">
            {PRIVACY_JOURNEY.map((item, index) => (
              <li key={item.label} className="landing-reveal-child" style={revealDelayStyle(index)}>
                <span className="landing-journey-dot">{index + 1}</span>
                <strong>{item.label}</strong>
                <p>{item.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-section landing-section--split landing-reveal">
          <div className="landing-section__eyebrow">
            <HugeiconsIcon icon={ViewOffIcon} size={22} />
            <span>Why this matters</span>
          </div>
          <div>
            <h2>Public rails, private numbers.</h2>
            <p>
              A normal airdrop reveals the cap table choreography: every wallet, every amount, every
              movement. ConfiDrop keeps the settlement public while moving the sensitive allocation
              data into encrypted flows that still feel like a normal Web3 app.
            </p>
          </div>
          <ul className="landing-bento">
            <li className="landing-bento__item landing-bento__item--wide landing-reveal-child" style={revealDelayStyle(0)}>
              <span>01</span>
              <h3>Encrypted by default</h3>
              <p>Recipient amounts are handled through confidential token primitives, not plain ERC-20 transfers.</p>
            </li>
            <li className="landing-bento__item landing-reveal-child" style={revealDelayStyle(1)}>
              <span>02</span>
              <h3>Selective reveal</h3>
              <p>Each recipient decrypts only their own allocation with their wallet.</p>
            </li>
            <li className="landing-bento__item landing-reveal-child" style={revealDelayStyle(2)}>
              <span>03</span>
              <h3>Built for operators</h3>
              <p>Admin mode keeps the setup flow direct: approve, fund, issue, share.</p>
            </li>
          </ul>
        </section>
          </div>
        </div>

        <div className="landing-zone landing-zone--workflows">
          <div className="landing-zone__inner">
        <section
          className="landing-before-after landing-section landing-reveal"
          aria-label="Before and after ConfiDrop"
        >
          <article
            className="landing-contrast-card landing-contrast-card--before landing-reveal-child"
            style={revealDelayStyle(0)}
          >
            <span>Before</span>
            <h2>Every allocation becomes public context.</h2>
            <p>
              Standard token distributions reveal wallet lists, transfer amounts, claim sizes, and
              treasury movement patterns to anyone watching the chain.
            </p>
          </article>
          <article
            className="landing-contrast-card landing-contrast-card--after landing-reveal-child"
            style={revealDelayStyle(1)}
          >
            <span>After ConfiDrop</span>
            <h2>Recipients get clarity. Observers get noise.</h2>
            <p>
              Campaign operators still get a clean workflow, while allocation sizes stay encrypted
              and each recipient decrypts only their own claim.
            </p>
          </article>
        </section>

        <section className="landing-section landing-reveal">
          <div className="landing-section__header">
            <p className="landing-kicker">Who it serves</p>
            <h2>Private allocations for the groups that make projects move.</h2>
          </div>
          <div className="landing-use-case-strip">
            {USE_CASES.map((item, index) => (
              <article key={item.title} className="landing-reveal-child" style={revealDelayStyle(index)}>
                <span />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-reveal">
          <div className="landing-section__header">
            <p className="landing-kicker">Live workflows</p>
            <h2>Not a mockup. Four working paths on Sepolia.</h2>
            <p>
              The page should sell the product, but the product also has to back it up. These are the
              actual flows already wired into the app.
            </p>
          </div>
          <div className="landing-flow-grid">
            {FLOW_CARDS.map((flow, index) => {
              const Icon = flow.icon;
              const onClick =
                flow.onClick === 'claim'
                  ? () => enterAsRecipient('/claim')
                  : () => enterAsIssuer(`/${flow.onClick}`);

              return (
                <article
                  key={flow.title}
                  className="landing-flow-card landing-reveal-child"
                  style={revealDelayStyle(index)}
                >
                  <span className="landing-flow-card__icon">
                    <HugeiconsIcon icon={Icon} size={26} />
                  </span>
                  <h3>{flow.title}</h3>
                  <p>{flow.body}</p>
                  <button type="button" onClick={onClick} className="landing-text-link">
                    {flow.action}
                    <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
                  </button>
                  <img
                    className="landing-flow-card__illus"
                    src={flow.illustration}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                  />
                </article>
              );
            })}
          </div>
        </section>
          </div>
        </div>

        <div className="landing-zone landing-zone--close">
          <div className="landing-zone__inner">
            <section className="landing-final-cta landing-reveal">
              <div className="landing-final-cta__watermark" aria-hidden="true">
                <HugeiconsIcon icon={Shield01Icon} size={240} />
              </div>
              <h2>Run confidential distributions without exposing who got how much.</h2>
              <p>
                Choose admin or recipient mode, fund a campaign with encrypted amounts, and share one
                claim link. Airdrops, vesting, and bulk disperse—all on Sepolia with ERC-7984 tokens.
              </p>
              <div className="landing-final-cta__actions landing-cta-buttons">
                <Button onClick={handleOpenApp}>
                  Launch app
                  <HugeiconsIcon icon={ArrowRight01Icon} size={20} />
                </Button>
                <Button variant="secondary" onClick={() => enterAsRecipient('/claim')}>
                  Claim as recipient
                </Button>
              </div>
            </section>
          </div>

          <footer
            className="landing-mega-footer landing-mega-footer--fullbleed landing-reveal"
            aria-label="ConfiDrop footer"
          >
            <div className="landing-mega-footer__inner">
              <nav className="landing-mega-footer__nav" aria-label="ConfiDrop pages">
                {LANDING_FOOTER_NAV.map((column) => (
                  <div key={column.title} className="landing-mega-footer__col">
                    <h3 className="landing-mega-footer__col-title">{column.title}</h3>
                    <ul className="landing-mega-footer__links">
                      {column.links.map((link) => (
                        <li key={link.label}>
                          {link.to.startsWith('#') ? (
                            <a href={link.to} className="landing-mega-footer__link">
                              {link.label}
                            </a>
                          ) : (
                            <Link to={link.to} className="landing-mega-footer__link">
                              {link.label}
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>

              <p className="landing-mega-footer__tagline">
                Confidential distributions, sealed by design.
              </p>

              <div className="landing-mega-footer__wordmark" aria-hidden="true">
                <strong>CONFIDROP</strong>
              </div>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
