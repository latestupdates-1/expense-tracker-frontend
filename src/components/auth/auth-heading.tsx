interface AuthHeadingProps {
  title: string;
  description: string;
}

/** Page heading and supporting copy shared by the auth forms. */
export function AuthHeading({ title, description }: AuthHeadingProps) {
  return (
    <header className="mb-6">
      <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-ink sm:text-[24px]">
        {title}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{description}</p>
    </header>
  );
}
