interface AuthHeadingProps {
  title: string;
  description: string;
}

/** Page heading and supporting copy shared by the login and signup forms. */
export function AuthHeading({ title, description }: AuthHeadingProps) {
  return (
    <header className="mb-7">
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[30px]">
        {title}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{description}</p>
    </header>
  );
}
