import Link from "next/link";
import type { ReactNode } from "react";

import {
  ArrowLeftRight,
  BarChart3,
  Check,
  ChevronDown,
  Download,
  FileDown,
  LayoutDashboard,
  ListPlus,
  Lock,
  Sparkles,
  Tags,
  type LucideIcon,
} from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { FAQ_ITEMS } from "@/lib/landing-content";
import { getCurrentYear } from "@/lib/landing-year";
import { cn } from "@/lib/utils";

import { BrowserFrame } from "./browser-frame";
import { LandingCtaActions, LandingHeroActions } from "./landing-actions";
import { LandingLinkButton } from "./landing-button";

export interface LandingImages {
  dashboard: boolean;
  dashboardOverview: boolean;
  reports: boolean;
  addTransaction: boolean;
  addMultiple: boolean;
}

const CONTAINER_CLASSES = "mx-auto w-full max-w-[1152px] px-4 sm:px-6 lg:px-8";
const SECTION_CLASSES = "py-14 sm:py-20 lg:py-24";

interface FeatureCard {
  icon: LucideIcon;
  title: string;
  description: string;
}

// Every feature below exists in the app: dashboard, transactions, categories,
// reports, PDF/CSV export and the bulk transaction page.
const FEATURE_CARDS: ReadonlyArray<FeatureCard> = [
  {
    icon: LayoutDashboard,
    title: "Dashboard overview",
    description:
      "See your available balance and this month's income and expenses the moment you sign in.",
  },
  {
    icon: ArrowLeftRight,
    title: "Transactions",
    description:
      "Record income and expenses, then search, filter and sort your full history.",
  },
  {
    icon: Tags,
    title: "Categories",
    description:
      "Organise spending with your own categories, and see how much goes where.",
  },
  {
    icon: BarChart3,
    title: "Monthly and yearly reports",
    description:
      "Track income and expenses month by month, and break spending down by category.",
  },
  {
    icon: Download,
    title: "Export your reports",
    description:
      "Download a monthly or yearly report as a PDF, or your data as a CSV file.",
  },
  {
    icon: ListPlus,
    title: "Add several at once",
    description:
      "Catching up on a week of receipts? Enter multiple transactions and save them together.",
  },
];

const STEPS: ReadonlyArray<{ title: string; description: string }> = [
  {
    title: "Create your account",
    description: "Sign up with your email. It only takes a moment.",
  },
  {
    title: "Record your money",
    description:
      "Add income and expenses as they happen, or catch up in batches.",
  },
  {
    title: "Understand your spending",
    description:
      "Check your dashboard and reports to see where your money goes.",
  },
];

const PRINCIPLES: ReadonlyArray<{
  icon: LucideIcon;
  title: string;
  description: string;
}> = [
  {
    icon: Lock,
    title: "Your data is yours",
    description: "Each account only sees its own transactions.",
  },
  {
    icon: Sparkles,
    title: "Simple by design",
    description: "No clutter. Just the numbers and tools you need.",
  },
  {
    icon: FileDown,
    title: "Take it with you",
    description: "Export your reports whenever you need them.",
  },
];

export function LandingHero({ images }: { images: LandingImages }) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="bg-surface pt-12 pb-14 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24"
    >
      <div
        className={cn(
          CONTAINER_CLASSES,
          "grid items-center gap-10 lg:grid-cols-[48fr_52fr] lg:gap-14",
        )}
      >
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <p className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-[13px] font-medium text-brand-strong">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-brand"
            />
            Personal expense tracking
          </p>
          <h1
            id="hero-heading"
            className="mt-5 text-[clamp(2rem,5vw,3.5rem)] leading-[1.12] font-semibold tracking-[-0.02em] text-balance text-ink"
          >
            Know exactly where your money goes.
          </h1>
          <p className="mt-5 max-w-[520px] text-base leading-[1.6] text-ink-secondary sm:text-lg">
            Record your income and expenses, organise them into categories, and
            see clear monthly and yearly reports, all in one calm, simple place.
          </p>
          <div className="mt-8 flex min-h-12 w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-center lg:justify-start">
            <LandingHeroActions />
          </div>
          <p className="mt-4 text-[13px] text-ink-secondary">
            Create an account in under a minute.
          </p>
        </div>

        <div className="w-full min-w-0 lg:-mr-6">
          <BrowserFrame
            file="dashboard.png"
            alt="My Finance dashboard showing available balance, monthly income and expenses"
            width={1600}
            height={1100}
            exists={images.dashboard}
            priority
            sizes="(min-width: 1280px) 600px, (min-width: 1024px) 52vw, (min-width: 640px) 90vw, 92vw"
            aspectClassName="aspect-[4/3] lg:aspect-[16/11]"
            className="mx-auto max-w-[720px] lg:max-w-none"
          />
        </div>
      </div>
    </section>
  );
}

export function LandingFeatures() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className={cn(SECTION_CLASSES, "scroll-mt-16 border-y border-line bg-canvas")}
    >
      <div className={CONTAINER_CLASSES}>
        <div className="mx-auto max-w-[560px] text-center">
          <p className="text-[13px] font-semibold tracking-wide text-brand-strong uppercase">
            Features
          </p>
          <h2
            id="features-heading"
            className="mt-3 text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-[-0.01em] text-ink"
          >
            Everything you need to stay on top of your money
          </h2>
          <p className="mt-3 text-base leading-[1.6] text-ink-secondary">
            Simple tools that do one job well.
          </p>
        </div>

        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_CARDS.map((card) => (
            <li
              key={card.title}
              className="rounded-card border border-line bg-surface p-6 transition-colors duration-150 [@media(hover:hover)]:hover:border-line-strong"
            >
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-brand-soft text-brand-strong">
                <card.icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-ink">
                {card.title}
              </h3>
              <p className="mt-1.5 text-sm leading-[1.6] text-ink-secondary">
                {card.description}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function SpotlightPoints({ points }: { points: ReadonlyArray<string> }) {
  return (
    <ul className="mt-6 space-y-3">
      {points.map((point) => (
        <li key={point} className="flex items-start gap-2.5 text-[15px] text-ink">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
            <Check className="size-3" strokeWidth={3} aria-hidden="true" />
          </span>
          {point}
        </li>
      ))}
    </ul>
  );
}

interface SpotlightRowProps {
  eyebrow: string;
  title: string;
  titleId: string;
  paragraph: string;
  points: ReadonlyArray<string>;
  reversed?: boolean;
  children: ReactNode;
}

function SpotlightRow({
  eyebrow,
  title,
  titleId,
  paragraph,
  points,
  reversed = false,
  children,
}: SpotlightRowProps) {
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[42fr_58fr] lg:gap-16">
      <div
        className={cn(
          "min-w-0 text-center lg:text-left",
          reversed && "lg:order-2",
        )}
      >
        <p className="text-[13px] font-semibold tracking-[0.12em] text-brand-strong uppercase">
          {eyebrow}
        </p>
        <h3
          id={titleId}
          className="mt-3 text-2xl leading-tight font-semibold text-ink lg:text-[1.75rem]"
        >
          {title}
        </h3>
        <p className="mt-3 text-base leading-[1.6] text-ink-secondary">
          {paragraph}
        </p>
        <SpotlightPoints points={points} />
      </div>
      <div className={cn("min-w-0", reversed && "lg:order-1")}>{children}</div>
    </div>
  );
}

export function LandingSpotlights({ images }: { images: LandingImages }) {
  return (
    <section
      aria-labelledby="spotlights-heading"
      className={cn(SECTION_CLASSES, "bg-surface")}
    >
      <h2 id="spotlights-heading" className="sr-only">
        Feature highlights
      </h2>
      <div className={cn(CONTAINER_CLASSES, "space-y-12 lg:space-y-20")}>
        <SpotlightRow
          eyebrow="Dashboard"
          title="A clear picture at a glance"
          titleId="spotlight-dashboard"
          paragraph="Your dashboard shows only what matters, so you can understand your finances in a few seconds."
          points={[
            "Available balance, income minus expenses",
            "This month's income and expenses, clearly labelled",
            "Your latest transactions, one click from the full list",
          ]}
        >
          <BrowserFrame
            file="dashboard-overview.png"
            alt="Dashboard balance and monthly summary cards"
            width={1400}
            height={1000}
            exists={images.dashboardOverview}
            sizes="(min-width: 1024px) 600px, (min-width: 640px) 90vw, 92vw"
            aspectClassName="aspect-[4/3]"
          />
        </SpotlightRow>

        <SpotlightRow
          eyebrow="Reports"
          title="See where the money goes"
          titleId="spotlight-reports"
          paragraph="Reports turn your records into a clear story, by month and by category."
          points={[
            "Income and expenses for every month of the year",
            "Spending broken down by category",
            "Pick any year to look back",
          ]}
          reversed
        >
          <BrowserFrame
            file="reports.png"
            alt="Yearly reports page with monthly income, expenses and spending by category"
            width={1400}
            height={1000}
            exists={images.reports}
            sizes="(min-width: 1024px) 600px, (min-width: 640px) 90vw, 92vw"
            aspectClassName="aspect-[4/3]"
          />
        </SpotlightRow>

        <SpotlightRow
          eyebrow="Transactions"
          title="Record in seconds"
          titleId="spotlight-record"
          paragraph="A quick form with just the essentials, so logging a purchase never feels like a chore."
          points={[
            "Income or expense in one tap",
            "Choose a category, or leave it blank",
            "Add several at once when you're catching up",
          ]}
        >
          <BrowserFrame
            file="add-transaction.png"
            alt="Add transaction dialog with type, date, description, category and amount fields"
            width={1000}
            height={900}
            exists={images.addTransaction}
            sizes="(min-width: 1024px) 600px, (min-width: 640px) 90vw, 92vw"
            aspectClassName="aspect-[4/3]"
          />
          {images.addMultiple ? (
            <BrowserFrame
              file="add-multiple.png"
              alt="Add multiple transactions page with several transaction rows"
              width={1400}
              height={1000}
              exists
              sizes="(min-width: 1024px) 600px, 90vw, 92vw"
              aspectClassName="aspect-[4/3]"
              className="mt-6 hidden lg:block"
            />
          ) : null}
        </SpotlightRow>
      </div>
    </section>
  );
}

export function LandingHowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className={cn(
        SECTION_CLASSES,
        "scroll-mt-16 border-t border-line bg-canvas",
      )}
    >
      <div className={CONTAINER_CLASSES}>
        <div className="mx-auto max-w-[560px] text-center">
          <p className="text-[13px] font-semibold tracking-wide text-brand-strong uppercase">
            How it works
          </p>
          <h2
            id="how-it-works-heading"
            className="mt-3 text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-[-0.01em] text-ink"
          >
            Up and running in three steps
          </h2>
        </div>

        <div className="relative mt-12">
          <span
            aria-hidden="true"
            className="absolute top-5 right-[16.6667%] left-[16.6667%] hidden h-px bg-line md:block"
          />
          <ol className="grid gap-8 md:grid-cols-3 md:gap-6">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="relative flex flex-col items-center text-center"
              >
                <span className="z-10 flex size-10 items-center justify-center rounded-full bg-brand-soft text-base font-semibold text-brand-strong">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink sm:text-[17px]">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[300px] text-[15px] leading-[1.6] text-ink-secondary">
                  {step.description}
                </p>
                {index < STEPS.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="mt-6 h-6 w-px bg-line md:hidden"
                  />
                ) : null}
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-10 flex justify-center">
          <LandingLinkButton
            href="/signup"
            variant="primary"
            size="md"
            withArrow
            className="w-full sm:w-auto"
          >
            Get started
          </LandingLinkButton>
        </div>
      </div>
    </section>
  );
}

export function LandingPrinciples() {
  return (
    <section
      aria-labelledby="principles-heading"
      className="border-b border-line bg-canvas pt-4 pb-14 sm:pt-6 sm:pb-16 lg:pt-8 lg:pb-20"
    >
      <h2 id="principles-heading" className="sr-only">
        Our principles
      </h2>
      <div className={CONTAINER_CLASSES}>
        <ul className="grid gap-8 md:grid-cols-3 md:divide-x md:divide-line md:gap-0">
          {PRINCIPLES.map((item) => (
            <li
              key={item.title}
              className="flex items-start gap-3 md:px-6 md:first:pl-0 md:last:pr-0"
            >
              <item.icon
                className="mt-0.5 size-5 shrink-0 text-ink-secondary"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm leading-[1.6] text-ink-secondary">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function LandingFaq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={cn(SECTION_CLASSES, "scroll-mt-16 bg-surface")}
    >
      <div className={CONTAINER_CLASSES}>
        <div className="mx-auto max-w-[560px] text-center">
          <p className="text-[13px] font-semibold tracking-wide text-brand-strong uppercase">
            FAQ
          </p>
          <h2
            id="faq-heading"
            className="mt-3 text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-[-0.01em] text-ink"
          >
            Questions, answered
          </h2>
        </div>

        <div className="mx-auto mt-10 max-w-[720px] divide-y divide-line border-y border-line">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group">
              <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-control px-1 py-4 text-base font-medium text-ink [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDown
                  className="size-5 shrink-0 text-ink-secondary transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-1 pb-5 pr-8 text-[15px] leading-[1.65] text-ink-secondary">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingFinalCta() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="border-y border-brand-line bg-brand-soft py-16 lg:py-20"
    >
      <div className={cn(CONTAINER_CLASSES, "text-center")}>
        <h2
          id="final-cta-heading"
          className="text-[clamp(1.75rem,3.5vw,2.25rem)] leading-tight font-semibold tracking-[-0.01em] text-ink"
        >
          Take control of your money today.
        </h2>
        <p className="mx-auto mt-3 max-w-[520px] text-base leading-[1.6] text-ink-secondary">
          Create your account and record your first transaction in minutes.
        </p>
        <div className="mt-8 flex min-h-12 flex-col items-center justify-center gap-3 sm:flex-row">
          <LandingCtaActions />
        </div>
      </div>
    </section>
  );
}

export async function LandingFooter() {
  const year = await getCurrentYear();

  return (
    <footer className="bg-surface pt-12 pb-8">
      <div className={CONTAINER_CLASSES}>
        <div className="grid gap-10 md:grid-cols-[1fr_auto]">
          <div>
            <BrandLogo className="[&>span:last-child]:text-base" />
            <p className="mt-3 max-w-[280px] text-sm text-ink-secondary">
              Simple personal expense tracking.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:gap-14">
            <div>
              <h2 className="text-[13px] font-semibold tracking-wide text-ink uppercase">
                Product
              </h2>
              <ul className="mt-3 space-y-1">
                <li>
                  <a
                    href="#features"
                    className="focus-ring inline-flex min-h-9 items-center rounded-control text-sm text-ink-secondary hover:text-ink"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="focus-ring inline-flex min-h-9 items-center rounded-control text-sm text-ink-secondary hover:text-ink"
                  >
                    How it works
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="focus-ring inline-flex min-h-9 items-center rounded-control text-sm text-ink-secondary hover:text-ink"
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="text-[13px] font-semibold tracking-wide text-ink uppercase">
                Account
              </h2>
              <ul className="mt-3 space-y-1">
                <li>
                  <Link
                    href="/login"
                    className="focus-ring inline-flex min-h-9 items-center rounded-control text-sm text-ink-secondary hover:text-ink"
                  >
                    Log in
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup"
                    className="focus-ring inline-flex min-h-9 items-center rounded-control text-sm text-ink-secondary hover:text-ink"
                  >
                    Get started
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-line pt-6">
          <p className="text-[13px] text-ink-secondary">
            © {year} My Finance. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
