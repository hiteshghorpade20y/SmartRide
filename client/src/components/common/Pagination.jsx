import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function Pagination({ page, limit, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));

  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between mt-4 px-1 text-xs text-slate-400">
      <div>
        Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} records
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="btn-secondary py-1 px-2.5 text-xs"
        >
          <ChevronLeft size={14} />
          <span>Previous</span>
        </button>

        <span className="font-mono text-slate-200 px-1 font-medium">
          Page {page} of {totalPages}
        </span>

        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="btn-secondary py-1 px-2.5 text-xs"
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
