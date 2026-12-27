import type { ReactNode } from "react";

/** Three measurements side by side. */
export function Meter({ items, label }: { items: { name: string; value: ReactNode }[]; label: string }) {
  return (
    <dl className="st-meter" aria-label={label}>
      {items.map(({ name, value }) => (
        <div key={name}>
          <dt>
            <small>{name}</small>
          </dt>
          <dd>
            <strong>{value}</strong>
          </dd>
        </div>
      ))}
    </dl>
  );
}
