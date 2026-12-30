'use client';

import React, { useEffect, useRef, useState } from 'react';
import { IconImage, IconTrash } from '@/components/Icons';

const MATH_SYMBOLS = [
  '×',
  '÷',
  '±',
  '≠',
  '≤',
  '≥',
  '≈',
  '∞',
  '√',
  '²',
  '³',
  '½',
  '¼',
  '¾',
  'π',
  '°',
  '∑',
  'Δ',
  'θ',
  'α',
  'β',
  '→',
  '⇒',
];

async function compressImageToWebP(file: File, maxWidth = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const webp = canvas.toDataURL('image/webp', 0.85);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86));
        } catch {
          resolve(String(reader.result));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface RichTextEditorProps {
  id?: string;
  label?: string;
  required?: boolean;
  helperText?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  compact?: boolean;
  allowImage?: boolean;
  imageUrl?: string | null;
  imageAlt?: string;
  onImageChange?: (url: string | null, alt: string) => void;
}

export function RichTextEditor({
  id,
  label,
  required,
  helperText,
  value,
  onChange,
  placeholder = 'Tulis teks di sini...',
  minHeight = 130,
  disabled = false,
  compact = false,
  allowImage = false,
  imageUrl = null,
  imageAlt = '',
  onImageChange,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [symbolOpen, setSymbolOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);

  const captureSelection = () => {
    const el = editorRef.current;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelectionOrEnd = () => {
    const el = editorRef.current;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!el || !sel) return;
    el.focus();
    sel.removeAllRanges();
    if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.addRange(savedRangeRef.current);
      return;
    }
    const endRange = document.createRange();
    endRange.selectNodeContents(el);
    endRange.collapse(false);
    sel.addRange(endRange);
  };

  // Sync external value changes without breaking cursor position during active typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value || '';
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    const isEmpty = html === '<br>' || html === '<p><br></p>' || html.trim() === '';
    onChange(isEmpty ? '' : html);
  };

  const exec = (command: string, commandVal?: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, commandVal);
    } catch {
      // Fallback ignored in unsupported environments
    }
    emitChange();
  };

  const insertSymbol = (sym: string) => {
    if (disabled) return;
    restoreSelectionOrEnd();
    try {
      document.execCommand('insertText', false, sym);
    } catch {
      if (editorRef.current) {
        editorRef.current.innerHTML += sym;
      }
    }
    captureSelection();
    emitChange();
    setSymbolOpen(false);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImageChange) return;
    setImgError(null);
    if (!file.type.startsWith('image/')) {
      setImgError('Pilih file gambar berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImgError('Ukuran gambar maksimal 5 MB.');
      return;
    }
    try {
      const dataUrl = await compressImageToWebP(file);
      onImageChange(dataUrl, imageAlt || file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  };

  const plainLen = value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim().length;

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span
            id={id ? `${id}-label` : undefined}
            onClick={() => editorRef.current?.focus()}
            className="block text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
          >
            {label} {required && <span className="text-[#B91C1C]">*</span>}
          </span>
          {helperText && <span className="text-[11px] text-[#64748B]">{helperText}</span>}
        </div>
      )}

      <div
        className={`rounded-2xl border bg-white transition-colors ${
          disabled
            ? 'border-[#E2E8F0] bg-[#F8FAFC]'
            : focused
            ? 'border-[#B91C1C] ring-2 ring-[#B91C1C]/10'
            : 'border-[#CBD5E1]'
        }`}
      >
        {/* WYSIWYG Toolbar */}
        {!disabled && (
          <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] rounded-t-2xl relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec('bold');
              }}
              title="Tebal (Ctrl+B)"
              className="min-w-[32px] h-8 px-2 rounded-lg text-xs font-extrabold text-[#334155] hover:bg-white hover:text-[#0F172A] hover:shadow-2xs cursor-pointer"
            >
              B
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec('italic');
              }}
              title="Miring (Ctrl+I)"
              className="min-w-[32px] h-8 px-2 rounded-lg text-xs italic font-serif font-bold text-[#334155] hover:bg-white hover:text-[#0F172A] hover:shadow-2xs cursor-pointer"
            >
              I
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec('underline');
              }}
              title="Garis Bawah (Ctrl+U)"
              className="min-w-[32px] h-8 px-2 rounded-lg text-xs underline font-bold text-[#334155] hover:bg-white hover:text-[#0F172A] hover:shadow-2xs cursor-pointer"
            >
              U
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec('subscript');
              }}
              title="Subskrip (contoh: H₂O)"
              className="min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold text-[#334155] hover:bg-white hover:text-[#0F172A] hover:shadow-2xs cursor-pointer"
            >
              x<sub className="text-[9px]">2</sub>
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec('superscript');
              }}
              title="Superskrip (contoh: m/s²)"
              className="min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold text-[#334155] hover:bg-white hover:text-[#0F172A] hover:shadow-2xs cursor-pointer"
            >
              x<sup className="text-[9px]">2</sup>
            </button>

            {!compact && (
              <>
                <span className="w-px h-5 bg-[#CBD5E1] mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    exec('insertUnorderedList');
                  }}
                  title="Daftar Poin"
                  className="h-8 px-2 rounded-lg text-xs font-semibold text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                >
                  • Daftar
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    exec('insertOrderedList');
                  }}
                  title="Daftar Bernomor"
                  className="h-8 px-2 rounded-lg text-xs font-semibold text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                >
                  1. Nomor
                </button>
                <span className="w-px h-5 bg-[#CBD5E1] mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    exec('justifyLeft');
                  }}
                  title="Rata Kiri"
                  className="h-8 px-2 rounded-lg text-[11px] font-semibold text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                >
                  Kiri
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    exec('justifyCenter');
                  }}
                  title="Rata Tengah"
                  className="h-8 px-2 rounded-lg text-[11px] font-semibold text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                >
                  Tengah
                </button>
              </>
            )}

            <span className="w-px h-5 bg-[#CBD5E1] mx-1" aria-hidden="true" />

            {/* Math / Science Symbol Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSymbolOpen((v) => !v)}
                title="Sisipkan simbol matematika & sains"
                className={`h-8 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  symbolOpen
                    ? 'bg-[#B91C1C] text-white'
                    : 'text-[#334155] hover:bg-white hover:text-[#0F172A]'
                }`}
              >
                ∑ Simbol
              </button>
              {symbolOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setSymbolOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-64 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2.5">
                    <p className="text-[11px] font-bold text-[#64748B] mb-2 px-1">
                      Klik simbol untuk menyisipkan
                    </p>
                    <div className="grid grid-cols-6 gap-1">
                      {MATH_SYMBOLS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            insertSymbol(sym);
                          }}
                          className="h-8 rounded-lg border border-[#F1F5F9] hover:border-[#B91C1C] hover:bg-[#FEF2F2] text-sm font-bold text-[#0F172A] cursor-pointer"
                        >
                          {sym}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {!compact && (
              <>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    exec('removeFormat');
                  }}
                  title="Bersihkan format teks"
                  className="h-8 px-2 rounded-lg text-[11px] font-semibold text-[#64748B] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                >
                  Bersihkan
                </button>
              </>
            )}

            {allowImage && onImageChange && (
              <div className="ml-auto flex items-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#B91C1C] hover:text-[#B91C1C] text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IconImage className="w-3.5 h-3.5" />
                  <span>{imageUrl ? 'Ganti Gambar' : 'Lampirkan Gambar'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Editable Canvas */}
        <div className="relative">
          {plainLen === 0 && (
            <div className="pointer-events-none absolute top-3 left-3.5 text-sm text-[#94A3B8] select-none">
              {placeholder}
            </div>
          )}
          <div
            id={id}
            ref={editorRef}
            role="textbox"
            aria-multiline="true"
            aria-labelledby={label && id ? `${id}-label` : undefined}
            contentEditable={!disabled}
            suppressContentEditableWarning
            onInput={() => {
              captureSelection();
              emitChange();
            }}
            onKeyUp={captureSelection}
            onMouseUp={captureSelection}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              captureSelection();
              setFocused(false);
              emitChange();
            }}
            style={{ minHeight: `${minHeight}px` }}
            className="w-full px-3.5 py-3 text-sm text-[#0F172A] leading-relaxed focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1.5"
          />
        </div>
      </div>

      {imgError && <p className="text-xs font-semibold text-[#B91C1C]">{imgError}</p>}

      {/* Attached Image Preview + Mandatory Alt Text */}
      {allowImage && imageUrl && onImageChange && (
        <div className="mt-2 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={imageAlt || 'Ilustrasi soal'}
            className="w-full sm:w-40 max-h-32 object-contain rounded-xl bg-white border border-[#E2E8F0] p-1 shrink-0"
          />
          <div className="flex-1 w-full space-y-2">
            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Deskripsi Gambar (Alt Text) <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={imageAlt}
                disabled={disabled}
                onChange={(e) => onImageChange(imageUrl, e.target.value)}
                placeholder="Contoh: Diagram segitiga siku-siku dengan alas 8 cm dan tinggi 6 cm"
                className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
              />
            </div>
            {!disabled && (
              <button
                type="button"
                onClick={() => onImageChange(null, '')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
              >
                <IconTrash className="w-3.5 h-3.5" />
                <span>Hapus gambar</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
