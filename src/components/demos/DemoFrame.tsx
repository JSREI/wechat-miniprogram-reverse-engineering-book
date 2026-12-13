import type { ReactNode } from 'react';

export function DemoFrame({
  title,
  badge,
  toolbar,
  note,
  children,
  flush,
}: {
  title: string;
  badge?: string;
  toolbar?: ReactNode;
  note?: string;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <div className="demo">
      <div className="demo-head">
        <span className="demo-title">
          {badge && <span className="demo-badge">{badge}</span>}
          {title}
        </span>
        {toolbar && <div className="demo-toolbar">{toolbar}</div>}
      </div>
      <div className={`demo-body${flush ? ' flush' : ''}`}>{children}</div>
      {note && <div className="demo-note">{note}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="seg" role="group">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={value === opt.value ? 'on' : undefined}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function formatOffset(n: number): string {
  return '0x' + n.toString(16).toUpperCase().padStart(4, '0');
}
