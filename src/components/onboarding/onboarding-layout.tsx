import type { ReactNode } from "react";

import { BrandLogo } from "@/components/layout/brand-logo";
import type { OnboardingStep } from "@/lib/onboarding";

import { OnboardingProgress } from "./onboarding-progress";

interface OnboardingLayoutProps {
  step: OnboardingStep;
  children: ReactNode;
}

/**
 * Full-page onboarding shell (no dashboard sidebar): a slim brand header and
 * a centered white surface (max ~600px) on the neutral canvas. Mobile uses
 * reduced padding and the card grows naturally with its content; from `sm`
 * up a minimum height keeps the step navigation in a consistent position.
 */
export function OnboardingLayout({ step, children }: OnboardingLayoutProps) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-[600px] items-center px-5 sm:px-6">
          <BrandLogo />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[600px] px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
        <div className="flex flex-col rounded-card border border-line bg-surface p-5 shadow-card sm:min-h-[600px] sm:p-8">
          <OnboardingProgress currentStep={step} />
          <div className="mt-6 flex flex-1 flex-col sm:mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
