"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { landingButtonClass } from "./landing-button";
import { useLandingSession } from "./landing-session";

const DASHBOARD_HREF = "/dashboard";
const SIGNUP_HREF = "/signup";
const LOGIN_HREF = "/login";

/**
 * Hero buttons. Logged-out buttons render first (and in the static HTML); a
 * signed-in visitor sees a single "Go to dashboard" button of the same height.
 */
export function LandingHeroActions() {
  const signedIn = useLandingSession();

  if (signedIn) {
    return (
      <Link
        href={DASHBOARD_HREF}
        className={landingButtonClass({
          variant: "primary",
          size: "md",
          className: "w-full sm:w-auto sm:min-w-[200px]",
        })}
      >
        Go to dashboard
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <>
      <Link
        href={SIGNUP_HREF}
        className={landingButtonClass({
          variant: "primary",
          size: "md",
          className: "w-full sm:w-auto",
        })}
      >
        Get started
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
      <Link
        href={LOGIN_HREF}
        className={landingButtonClass({
          variant: "secondary",
          size: "md",
          className: "w-full sm:w-auto",
        })}
      >
        Log in
      </Link>
    </>
  );
}

/** Final call-to-action buttons. */
export function LandingCtaActions() {
  const signedIn = useLandingSession();

  if (signedIn) {
    return (
      <Link
        href={DASHBOARD_HREF}
        className={landingButtonClass({
          variant: "primary",
          size: "md",
          className: "w-full sm:w-auto sm:min-w-[200px]",
        })}
      >
        Go to dashboard
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <>
      <Link
        href={SIGNUP_HREF}
        className={landingButtonClass({
          variant: "primary",
          size: "md",
          className: "w-full sm:w-auto",
        })}
      >
        Get started
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
      <Link
        href={LOGIN_HREF}
        className={landingButtonClass({
          variant: "text",
          size: "md",
          className: "w-full sm:w-auto",
        })}
      >
        Log in
      </Link>
    </>
  );
}
