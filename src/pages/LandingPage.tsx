import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { isAuthenticated } from '../api/client';
import Spinner from '../components/ui/Spinner';
import SiteFooter from '../components/layout/SiteFooter';
import { usePostLoginRedirect } from '../hooks/usePostLoginRedirect';

// Card order and words approved by Clayton, 30 Nov 2026 (rev 48 walk, item 10): the floor leads; the portals card is what already exists, not the headline.
const FEATURES = [
  {
    title: 'The production floor',
    description:
      'Pooled lines become batches by stock and lane; held orders say what they wait on and who clears them; every push-out is one confirmed decision.',
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15a2.25 2.25 0 0 1 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z" />
      </svg>
    ),
  },
  {
    title: 'Order intake from your channels',
    description:
      "Orders from your customers' procurement systems and email arrive on their own and are read into one record, ready for the floor.",
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 0 0-2.455 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
      </svg>
    ),
  },
  {
    title: 'DocketManager push',
    description:
      'A batch goes to your MIS (DocketManager today) as one job with its ticket and its files, and its DocketManager number is kept on the batch.',
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
      </svg>
    ),
  },
  {
    title: 'Proofs and files',
    description:
      'Art comes with the line from its channel or is held until a person supplies it; proofs are approved in the portal and the approval is kept.',
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
      </svg>
    ),
  },
  {
    title: 'Your whole team, in the loop',
    description:
      'Invite staff, give each person the role they need, and see who did what, when: the audit trail is part of the product.',
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
      </svg>
    ),
  },
  {
    title: 'Branded customer portals',
    description:
      'Your customers already order through their own branded portals; those orders flow onto the same floor.',
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a2.625 2.625 0 0 1 0-3.712L12 2.25l8.25 3.387a2.625 2.625 0 0 1 0 3.712M3.75 9.349H20.25" />
      </svg>
    ),
  },
];

export default function LandingPage() {
  const postLoginRedirect = usePostLoginRedirect();
  // Rev 48 walk (30 Nov 2026), item 10: the hero and the card order as Clayton
  // approved, verbatim — the production floor is the initiative; the portals
  // card stays as what already exists. Buttons and the closing section unchanged.
  // fe #130 (dispatch 27 Nov 2026 evening, B; copy approved 28 Nov): while
  // sign-up is closed this page offers no sign-up door whatever the server
  // says — the CTAs are Sign in and Request access (→ /contact). The gate
  // (t04, 18 Nov 2026) stays in code for /login.
  // belq (30 Oct 2026): this page is where a visitor is offered sign-in, so it
  // must never be where a signed-in user lands. One is sent on to their own
  // place instead. Ruling 26 Nov 2026 item 10(b), bead hasx: the sign-in form
  // itself lives on /login alone; this page links to it.
  const signedIn = isAuthenticated();
  useEffect(() => {
    if (signedIn) void postLoginRedirect();
  }, [signedIn, postLoginRedirect]);

  if (signedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-light">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-light">
      {/* ───── NAV ───── */}
      <nav className="sticky top-0 z-50 border-b border-gray-100 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <img src="/teaky-logo.svg" alt="Teaky" className="h-9 w-9" />
            <span className="font-heading text-xl font-bold tracking-tight text-brand-dark">
              teaky
            </span>
          </Link>
          <div className="flex items-center gap-6">
            <a
              href="#features"
              className="hidden text-sm font-medium text-bark transition hover:text-teak sm:block"
            >
              Features
            </a>
            <Link
              to="/login"
              className="hidden text-sm font-medium text-bark transition hover:text-teak sm:block"
            >
              Sign in
            </Link>
            <Link
              to="/contact"
              className="rounded-full bg-coral px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 hover:shadow-md"
            >
              Request access
            </Link>
          </div>
        </div>
      </nav>

      {/* ───── HERO ───── */}
      <section className="relative overflow-hidden">
        {/* Soft background washes */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -right-24 h-[500px] w-[500px] rounded-full bg-teak/8 blur-[120px]" />
          <div className="absolute top-40 -left-24 h-[400px] w-[400px] rounded-full bg-teak-light/10 blur-[120px]" />
          <div className="absolute bottom-0 right-1/3 h-[300px] w-[300px] rounded-full bg-gold/8 blur-[120px]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-6 pb-24 pt-16 lg:pt-24">
          <div className="max-w-3xl">
            <div>
              <div className="mb-6 inline-flex items-center rounded-full border border-teak/20 bg-teak/5 px-4 py-1.5">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-teak-dark">
                  One floor, every channel
                </span>
              </div>

              <h1 className="font-heading text-5xl font-extrabold leading-[1.1] tracking-tight text-brand-dark sm:text-6xl lg:text-7xl">
                Vision, meet{' '}
                <span className="bg-gradient-to-r from-teak-dark via-teak to-teak-light bg-clip-text text-transparent">
                  velocity.
                </span>
              </h1>

              <h2 className="mt-4 font-heading text-3xl font-bold leading-tight tracking-tight text-brand-dark sm:text-4xl lg:text-5xl">
                Grow without the grind.
              </h2>

              <p className="mt-6 max-w-xl text-lg leading-relaxed text-bark">
                Teaky streamlines a commercial printer&apos;s whole operation. Orders from every source — your portals, your customers&apos; procurement systems and email — land in one place, where the people who run the floor check, batch and push them to the press and to your MIS (DocketManager today) with one confirmed decision each. Production, shipping and the numbers are tracked in one system, and every decision is on the record.
              </p>

              <div className="mt-10 flex flex-wrap gap-4">
                <Link
                  to="/login"
                  className="rounded-full bg-teak-dark px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teak-dark/25 transition hover:bg-teak hover:shadow-xl hover:shadow-teak/30"
                >
                  Sign in
                </Link>
                <Link
                  to="/contact"
                  className="rounded-full bg-coral px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-coral/25 transition hover:brightness-110 hover:shadow-xl hover:shadow-coral/30"
                >
                  Request access
                </Link>
                <a
                  href="#features"
                  className="rounded-full border border-teak/30 px-8 py-3.5 text-sm font-semibold text-teak-dark transition hover:border-teak hover:bg-teak/5"
                >
                  See what runs
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───── FEATURES ───── */}
      <section id="features" className="relative bg-white py-28">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/2 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-teak/20 to-transparent" />
        </div>

        <div className="mx-auto max-w-7xl px-6">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-[0.15em] text-teak">
              What runs today
            </p>
            <h2 className="mt-3 font-heading text-3xl font-bold text-brand-dark sm:text-4xl">
              Everything you need, nothing you don&apos;t
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-bark">
              From a customer&apos;s portal to the press, Teaky carries the order and keeps the record.
            </p>
          </div>

          <div className="mt-20 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-gray-100 bg-white p-8 transition hover:border-teak/20 hover:shadow-lg hover:shadow-teak/5"
              >
                <div className="mb-5 inline-flex rounded-xl bg-teak/10 p-3 text-teak transition group-hover:bg-teak/15">
                  {feature.icon}
                </div>
                <h3 className="font-heading text-lg font-semibold text-brand-dark">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-bark">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───── CTA ───── */}
      <section className="bg-gradient-to-br from-teak-dark to-teak py-20">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="font-heading text-3xl font-bold text-white sm:text-4xl">
            Working with a shop that runs on Teaky?
          </h2>
          <p className="mt-4 text-lg text-white/80">
            Access is by invitation while we work with our first shops. If your print shop or your
            customers should be next, tell us.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link
              to="/contact"
              className="rounded-full bg-white px-10 py-3.5 text-sm font-semibold text-teak-dark shadow-lg transition hover:shadow-xl"
            >
              Request access
            </Link>
            <Link
              to="/login"
              className="rounded-full border border-white/30 px-10 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>

      {/* ───── FOOTER ───── */}
      <footer className="bg-brand-dark py-12">
        <div className="mx-auto max-w-7xl px-6">
          {/* One footer (dispatch 27 Nov 2026 evening, A): the site footer carries the links; the page adds only its mark and the copyright line. */}
          <div className="flex items-center justify-center gap-2">
            <img src="/teaky-logo.svg" alt="Teaky" className="h-7 w-7" />
            <span className="font-heading text-sm font-semibold text-white">teaky</span>
          </div>
          <div className="mt-8 border-t border-gray-700 pt-6 text-center">
            <SiteFooter tone="dark" />
            <p className="text-sm text-gray-500">
              &copy; {new Date().getFullYear()} Teaky. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
