import { Check } from "lucide-react";

import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

interface OnboardingProgressProps {
  currentStep: OnboardingStep;
}

type StepStatus = "completed" | "active" | "upcoming";

function getStatus(step: OnboardingStep, currentStep: OnboardingStep): StepStatus {
  if (step < currentStep) return "completed";
  if (step === currentStep) return "active";
  return "upcoming";
}

/**
 * Three-step progress indicator: current step number, a thin segment per step
 * and a labelled list. Status is conveyed by icon/number, weight and text
 * (not colour alone): completed steps show a check, the active step shows its
 * number in a soft green badge, upcoming steps show a muted outline number.
 */
export function OnboardingProgress({ currentStep }: OnboardingProgressProps) {
  return (
    <div>
      <p className="text-[13px] font-medium text-ink-secondary">
        Step <span className="text-ink">{currentStep}</span> of {ONBOARDING_STEPS.length}
      </p>

      <ol
        aria-label="Onboarding progress"
        className="mt-3 grid grid-cols-3 gap-2.5 sm:gap-3"
      >
        {ONBOARDING_STEPS.map((item) => {
          const status = getStatus(item.step, currentStep);
          return (
            <li
              key={item.step}
              aria-current={status === "active" ? "step" : undefined}
              className="min-w-0"
            >
              <div
                aria-hidden="true"
                className={cn(
                  "h-1.5 rounded-full transition-colors duration-150",
                  status === "completed" && "bg-brand-strong",
                  status === "active" && "bg-brand",
                  status === "upcoming" && "bg-line",
                )}
              />
              <div className="mt-2 flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none",
                    status === "completed" && "bg-brand text-on-brand",
                    status === "active" && "bg-brand-soft text-brand-strong ring-1 ring-brand/40",
                    status === "upcoming" &&
                      "border border-line-strong bg-surface text-ink-secondary",
                  )}
                >
                  {status === "completed" ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : (
                    item.step
                  )}
                </span>
                <span
                  className={cn(
                    "text-[11px] leading-4 sm:text-xs",
                    status === "active"
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-secondary",
                  )}
                >
                  {item.label}
                  <span className="sr-only">
                    {status === "completed"
                      ? " (completed)"
                      : status === "active"
                        ? " (current step)"
                        : " (upcoming)"}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
