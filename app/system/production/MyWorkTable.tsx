"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useT } from "../i18n";
import { Pagination } from "../ui";

type WorkTableRow = { key: string; cells: ReactNode[] };
const phoneQuery = "(max-width: 720px)";
const compactQuery = "(max-height: 800px)";

function subscribeToPageSize(callback: () => void) {
  const queries = [window.matchMedia(phoneQuery), window.matchMedia(compactQuery)];
  queries.forEach((query) => query.addEventListener("change", callback));
  return () => queries.forEach((query) => query.removeEventListener("change", callback));
}

function viewportPageSize() {
  if (window.matchMedia(phoneQuery).matches) return 3;
  return window.matchMedia(compactQuery).matches ? 4 : 6;
}

export function MyWorkTable({ label, columns, rows, empty, loading = false }: { label: string; columns: string[]; rows: WorkTableRow[]; empty: string; loading?: boolean }) {
  const t = useT();
  const [requestedPage, setPage] = useState(1);
  const pageSize = useSyncExternalStore(subscribeToPageSize, viewportPageSize, () => 6);
  // Keep table semantics on mobile browsers when the rows use a wrapping layout.
  const stacked = pageSize === 3;
  const pageCount = Math.ceil(rows.length / pageSize);
  const page = Math.min(requestedPage, Math.max(1, pageCount));
  const offset = (page - 1) * pageSize;
  if (!rows.length) {
    return loading ? (
      <p className="my-work-table-notice" role="status">
        <span className="spinner" /> {t("Loading your work…")}
      </p>
    ) : (
      <p className="my-work-table-notice" role="status">
        {t(empty)}
      </p>
    );
  }
  return (
    <div className="my-work-table">
      <table role={stacked ? "table" : undefined} aria-label={t(label)}>
        <thead>
          <tr role={stacked ? "row" : undefined}>
            {columns.map((column) => (
              <th key={column} role={stacked ? "columnheader" : undefined} scope="col">
                {t(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role={stacked ? "rowgroup" : undefined}>
          {rows.slice(offset, offset + pageSize).map((row) => (
            <tr role={stacked ? "row" : undefined} key={row.key}>
              {row.cells.map((cell, index) => (
                <td role={stacked ? "cell" : undefined} key={columns[index]} data-column={columns[index]} data-label={index > 0 ? t(columns[index]!) : undefined}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {pageCount > 1 ? (
        <div data-guide="work.page">
          <Pagination page={page} pageCount={pageCount} from={offset + 1} to={Math.min(offset + pageSize, rows.length)} total={rows.length} onPage={setPage} />
        </div>
      ) : null}
    </div>
  );
}
