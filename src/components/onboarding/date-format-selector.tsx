"use client";

import { Field, NativeSelect } from "@/components/ui/field";
import type { DateFormat } from "@/lib/api/types";
import { DATE_FORMAT_OPTIONS, getDateFormatOption } from "@/lib/onboarding";

interface DateFormatSelectorProps {
  id?: string;
  label?: string;
  value: DateFormat;
  onChange: (value: DateFormat) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  optional?: boolean;
}

/** Date format picker; the helper text previews the selected format. */
export function DateFormatSelector({
  id = "date-format",
  label = "Date format",
  value,
  onChange,
  error,
  hint,
  disabled = false,
  optional = false,
}: DateFormatSelectorProps) {
  const selected = getDateFormatOption(value);
  const supportingText = hint ?? `Example: ${selected.example}`;

  return (
    <Field id={id} label={label} error={error} hint={supportingText} optional={optional}>
      {(control) => (
        <NativeSelect
          {...control}
          name="dateFormat"
          value={value}
          onChange={(event) => onChange(event.target.value as DateFormat)}
          hasError={Boolean(error)}
          disabled={disabled}
        >
          {DATE_FORMAT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
}
