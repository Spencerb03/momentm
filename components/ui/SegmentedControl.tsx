"use client";
// A row of mutually exclusive choices (built on radio buttons, so it works
// with keyboard and screen readers). Reusable for any "pick one" setting.

type Option<T extends string> = { value: T; label: string };

export default function SegmentedControl<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="segmented">
        {options.map((opt) => (
          <label key={opt.value} className={opt.value === value ? "selected" : undefined}>
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={opt.value === value}
              onChange={() => onChange(opt.value)}
            />
            {opt.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
