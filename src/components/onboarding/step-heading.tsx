import type { Ref } from "react";

interface StepHeadingProps {
  title: string;
  description: string;
  headingRef?: Ref<HTMLHeadingElement>;
}

/** Heading and supporting copy at the top of each onboarding step. */
export function StepHeading({ title, description, headingRef }: StepHeadingProps) {
  return (
    <header>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-[28px] font-semibold leading-tight tracking-tight text-ink focus:outline-none"
      >
        {title}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{description}</p>
    </header>
  );
}
