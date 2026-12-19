import type { ComponentProps, ReactNode } from "react";

import { errorInputClassName, Field, inputClassName } from "@/components/ui/field";
import { cn } from "@/lib/utils";

interface AuthFormFieldProps extends Omit<ComponentProps<"input">, "id" | "className"> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
}

/** Labeled text input wired to its error/helper text for auth forms. */
export function AuthFormField({
  id,
  label,
  error,
  hint,
  optional,
  ...inputProps
}: AuthFormFieldProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} optional={optional}>
      {(control) => (
        <input
          {...inputProps}
          {...control}
          className={cn(inputClassName, error && errorInputClassName)}
        />
      )}
    </Field>
  );
}
