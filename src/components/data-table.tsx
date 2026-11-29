import type { ReactNode } from "react";

// The one records-table look used across the app (Attio-style): a hairline
// frame, quiet uppercase column headers, compact 13px rows that highlight on
// hover. Presentational only — callers own sorting, filtering and row state.
// Wide tables scroll inside the frame, never the page.

export function DataTable({
  children,
  minWidth = 720,
  className = "",
}: {
  children: ReactNode;
  // From tablet width up, the table scrolls inside its frame below this width.
  // On phones there is no minimum: callers hide secondary columns instead.
  minWidth?: number;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto rounded-lg border border-slate-200 bg-white ${className}`}>
      <table
        className="w-full border-separate border-spacing-0 text-xs sm:min-w-[var(--dt-min)]"
        style={{ ["--dt-min" as string]: `${minWidth}px` }}
      >
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  align = "left",
  className = "",
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
}) {
  const a = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <th
      className={`whitespace-nowrap border-b border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-slate-500 ${a} ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  className = "",
  colSpan,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  colSpan?: number;
}) {
  const a = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <td colSpan={colSpan} className={`border-b border-slate-100 px-3 py-2 align-middle text-slate-700 ${a} ${className}`}>
      {children}
    </td>
  );
}

// Row with the shared hover treatment. Pass `onClick` to make the whole row
// open its record; `active` marks the expanded/selected row.
export function Tr({
  children,
  onClick,
  active,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  className?: string;
}) {
  return (
    <tr
      onClick={onClick}
      className={`group/row transition-colors ${onClick ? "cursor-pointer" : ""} ${
        active ? "bg-slate-50" : "hover:bg-slate-50/80"
      } ${className}`}
    >
      {children}
    </tr>
  );
}

// Avatar + name + muted secondary line — the leading cell for a person record.
export function PersonCell({
  name,
  secondary,
  photoUrl,
  blur,
}: {
  name: string;
  secondary?: ReactNode;
  photoUrl?: string | null;
  blur?: boolean;
}) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  const initials = `${parts[0]?.[0] ?? "?"}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${blur ? "demo-blur" : ""}`} />
        ) : (
          initials
        )}
      </span>
      <span className="min-w-0">
        <span className={`block truncate font-medium text-slate-900 ${blur ? "demo-blur" : ""}`}>{name}</span>
        {secondary ? <span className="block truncate text-[11px] text-slate-500">{secondary}</span> : null}
      </span>
    </span>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-12 text-center text-xs text-slate-500">
        {children}
      </td>
    </tr>
  );
}
