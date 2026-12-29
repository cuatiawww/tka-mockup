'use client';

import React from 'react';

interface PaginationBarProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function PaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = 'data',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
      <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-[#475569]">
        <span className="tabular-nums-mono">
          Menampilkan <strong className="text-[#0F172A]">{startIdx}–{endIdx}</strong> dari{' '}
          <strong className="text-[#0F172A]">{totalItems}</strong> {itemLabel}
        </span>

        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
          <span>Tampilkan:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A]"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} baris
              </option>
            ))}
            <option value={9999}>Semua</option>
          </select>
        </label>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-xs font-bold text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            ← Sebelumnya
          </button>
          <span className="px-2.5 text-xs font-extrabold tabular-nums-mono text-[#0F172A]">
            Hal {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-xs font-bold text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Berikutnya →
          </button>
        </div>
      )}
    </div>
  );
}
