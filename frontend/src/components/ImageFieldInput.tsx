'use client';

import React, { useId, useRef, useState } from 'react';
import { IconClose, IconImage, IconUpload } from '@/components/Icons';

interface ImageFieldInputProps {
  value?: string;
  onChange: (nextUrl: string | undefined) => void;
  label?: string;
  compact?: boolean;
  maxWidth?: number;
}

function compressImageFile(file: File, maxWidth: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (PNG, JPG, WebP, atau SVG).'));
      return;
    }

    // Keep SVG crisp directly as data URL
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Gagal membaca file SVG.'));
      };
      reader.onerror = () => reject(new Error('Gagal membaca file SVG.'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const webp = canvas.toDataURL('image/webp', 0.82);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Gagal membuka file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function ImageFieldInput({
  value,
  onChange,
  label = 'Gambar Soal / Diagram (Opsional)',
  compact = false,
  maxWidth = 900,
}: ImageFieldInputProps) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlMode, setUrlMode] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await compressImageFile(file, maxWidth);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const applyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('/') && !trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('data:image/')) {
      setError('Gunakan URL diawali https://, /images/..., atau unggah file langsung.');
      return;
    }
    setError(null);
    onChange(trimmed);
    setUrlDraft('');
    setUrlMode(false);
  };

  if (compact) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="tka-btn min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
          >
            <IconImage className="w-3.5 h-3.5" />
            <span>{busy ? 'Memproses...' : value ? 'Ganti Gambar' : '+ Gambar Opsi'}</span>
          </button>

          <button
            type="button"
            onClick={() => setUrlMode((v) => !v)}
            className="min-h-[36px] px-2.5 py-1 rounded-full text-[11px] font-semibold text-[#475569] hover:text-[#1D4ED8] hover:bg-white cursor-pointer"
          >
            {urlMode ? 'Tutup URL' : 'Pakai URL'}
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#B91C1C] bg-[#FEE2E2] hover:bg-[#FECACA] cursor-pointer"
            >
              <IconClose className="w-3 h-3" />
              <span>Hapus</span>
            </button>
          )}
        </div>

        {urlMode && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="/images/tka/opsi-grafik-a.svg atau https://..."
              className="flex-1 min-h-[38px] px-3 py-1 text-xs rounded-xl border border-[#CBD5E1] bg-white"
            />
            <button
              type="button"
              onClick={applyUrl}
              className="min-h-[38px] px-3 py-1 rounded-full text-xs font-bold bg-[#1D4ED8] text-white cursor-pointer"
            >
              Pasang
            </button>
          </div>
        )}

        {error && <p className="text-[11px] font-semibold text-[#B91C1C]">{error}</p>}

        {value && (
          <div className="inline-block rounded-xl border border-[#CBD5E1] bg-white p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Pratinjau gambar pilihan jawaban"
              className="max-h-24 w-auto object-contain rounded-lg"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
          <IconImage className="w-4 h-4 text-[#1D4ED8]" />
          <span>{label}</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="tka-btn min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
          >
            <IconUpload className="w-3.5 h-3.5" />
            <span>{busy ? 'Mengompres...' : value ? 'Ganti File Gambar' : 'Unggah Gambar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setUrlMode((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1D4ED8] cursor-pointer"
          >
            {urlMode ? 'Tutup URL' : 'Tempel URL'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA] cursor-pointer"
            >
              <IconClose className="w-3.5 h-3.5" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>

      {urlMode && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="Tempel URL gambar (/images/tka/segitiga-trig.svg atau https://...)"
            className="flex-1 min-h-[42px] px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
          />
          <button
            type="button"
            onClick={applyUrl}
            className="min-h-[42px] px-4 py-2 rounded-full text-xs font-bold bg-[#1D4ED8] text-white cursor-pointer"
          >
            Terapkan URL
          </button>
        </div>
      )}

      {error && <p className="text-xs font-semibold text-[#B91C1C]">{error}</p>}

      {value ? (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Pratinjau gambar soal"
            className="max-h-56 w-auto object-contain rounded-lg"
          />
        </div>
      ) : (
        <p className="text-[11px] text-[#475569]">
          Mendukung PNG, JPG, WebP, atau SVG (dikompres otomatis agar ringan disimpan di JSON lokal browser).
        </p>
      )}
    </div>
  );
}
