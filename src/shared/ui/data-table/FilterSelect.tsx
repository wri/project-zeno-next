import { Field, NativeSelect } from "@chakra-ui/react";
import type { Option } from "@/src/shared/lib/data-table";

/** A labelled single-choice filter; `anyLabel` is its off state (null). */
export function FilterSelect<T extends string>({
  id,
  label,
  anyLabel,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  anyLabel: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <Field.Root id={id} width="auto">
      <Field.Label fontSize="xs">{label}</Field.Label>
      <NativeSelect.Root size="sm" width="auto">
        <NativeSelect.Field
          value={value ?? ""}
          onChange={(e) =>
            onChange(
              options.find((o) => o.value === e.target.value)?.value ?? null
            )
          }
        >
          <option value="">{anyLabel}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
    </Field.Root>
  );
}
