import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { TransactionType } from '../types/finance';
import { MAX_CATEGORY_LENGTH } from '../utils/finance';

export interface CategorySelectProps {
  id: string;
  cashflowType: TransactionType;
  categories: readonly string[];
  value: string;
  onChange: (category: string) => void;
  onAddCategory: (name: string) => Promise<{ ok: boolean; category?: string; error?: string }>;
  onRemoveCategory: (name: string) => Promise<{ ok: boolean; error?: string }>;
  accent?: 'blue' | 'pink';
}

const CREATE_PLACEHOLDERS: Record<TransactionType, string> = {
  outflow: 'e.g., Pet Care or Subscriptions',
  inflow: 'e.g., Bonus or Rental Income',
  savings: 'e.g., House Fund or Education',
};

export function CategorySelect({
  id,
  cashflowType,
  categories,
  value,
  onChange,
  onAddCategory,
  onRemoveCategory,
  accent = 'blue',
}: CategorySelectProps) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close when switching cashflow type so creator resets cleanly
  useEffect(() => {
    setCreating(false);
    setDraftName('');
    setActionError(null);
  }, [cashflowType]);

  // Focus input when entering create mode
  useEffect(() => {
    if (creating) {
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [creating]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setCreating(false);
        setDraftName('');
        setActionError(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (creating) {
          setCreating(false);
          setDraftName('');
          setActionError(null);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, creating]);

  const handleSelect = (cat: string) => {
    onChange(cat);
    setOpen(false);
    setCreating(false);
    setDraftName('');
    setActionError(null);
  };

  const handleCreateSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await onAddCategory(draftName);
      if (!res.ok || !res.category) {
        setActionError(res.error ?? 'Could not add category.');
        return;
      }
      onChange(res.category);
      setDraftName('');
      setCreating(false);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (e: React.MouseEvent, cat: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await onRemoveCategory(cat);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not remove category.');
        return;
      }
      if (cat === value) {
        const nextRemaining = categories.find((item) => item !== cat);
        if (nextRemaining) {
          onChange(nextRemaining);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const accentText = accent === 'pink' ? 'text-[#A63D68]' : 'text-[#0F5CA8]';
  const accentSoftBg =
    accent === 'pink'
      ? 'bg-[#FEF6F9] text-[#5C203B] border border-[#F2C7D7] hover:bg-[#F7D7E3]'
      : 'bg-[#E9F3FC] text-[#0F5CA8] hover:bg-[#D7E9FA]';
  const accentSolidBtn =
    accent === 'pink'
      ? 'bg-[#F7D7E3] border border-[#E5ACC2] hover:bg-[#F0C0D3] text-[#5C203B]'
      : 'bg-[#0F5CA8] hover:bg-[#0B4B8A] text-white';

  const canRemoveAny = categories.length > 1;

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        onClick={() => {
          setOpen((prev) => !prev);
          setActionError(null);
        }}
        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] focus:border-[#0F5CA8] flex items-center justify-between gap-2 text-left transition-colors hover:border-[#94B8D4]"
      >
        <span className="truncate font-medium">{value || categories[0] || 'Select category'}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#5C768C] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label="Category options"
          className="mt-1.5 w-full rounded-2xl border border-[#CBDCE8] bg-white shadow-lg overflow-hidden z-30"
        >
          {/* Category Option Rows with Per-Row Remove Button */}
          <ul className="max-h-52 overflow-y-auto divide-y divide-[#F1F6FA] py-1">
            {categories.map((cat) => {
              const selected = cat === value;
              return (
                <li
                  key={cat}
                  role="option"
                  aria-selected={selected}
                  className={`flex items-center justify-between gap-1 pl-2 pr-1.5 py-0.5 transition-colors ${
                    selected ? 'bg-[#F3F8FD]' : 'hover:bg-[#F6F9FC]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(cat)}
                    className="flex-1 min-h-[40px] px-2 py-1.5 text-left text-sm flex items-center gap-2 min-w-0"
                  >
                    <span className="w-4 h-4 inline-flex items-center justify-center shrink-0">
                      {selected && <Check className={`w-4 h-4 ${accentText}`} aria-hidden="true" />}
                    </span>
                    <span
                      className={`truncate ${
                        selected ? 'font-semibold text-[#0B253A]' : 'text-[#243B4E]'
                      }`}
                    >
                      {cat}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!canRemoveAny || busy}
                    onClick={(e) => void handleRemove(e, cat)}
                    aria-label={`Remove ${cat} category`}
                    title={
                      canRemoveAny
                        ? `Remove "${cat}" from dropdown`
                        : 'Keep at least one category'
                    }
                    className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-[#7D95A8] hover:text-[#C81E1E] hover:bg-[#FEF2F2] disabled:opacity-35 disabled:hover:text-[#7D95A8] disabled:hover:bg-transparent transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Inline Error Feedback */}
          {actionError && (
            <p
              role="alert"
              className="px-3.5 py-2 text-xs font-medium text-[#C81E1E] bg-[#FEF2F2] border-t border-[#FECACA]"
            >
              {actionError}
            </p>
          )}

          {/* Create Your Own Category Action / Inline Input */}
          <div className="p-2 border-t border-[#E6EFF5] bg-[#FAFBFD]">
            {creating ? (
              <div className="space-y-2">
                <label htmlFor={`${id}-new-category`} className="block text-xs font-semibold text-[#3B556B]">
                  New category name
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={inputRef}
                    id={`${id}-new-category`}
                    type="text"
                    maxLength={MAX_CATEGORY_LENGTH}
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        void handleCreateSubmit();
                      }
                    }}
                    placeholder={CREATE_PLACEHOLDERS[cashflowType]}
                    className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBDCE8] bg-white text-sm text-[#0B253A] placeholder:text-[#7D95A8] focus:border-[#0F5CA8]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateSubmit()}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${accentSolidBtn}`}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreating(false);
                      setDraftName('');
                      setActionError(null);
                    }}
                    aria-label="Cancel new category"
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-[#CBDCE8] bg-white text-[#5C768C] hover:bg-[#EEF5FA] inline-flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCreating(true);
                  setActionError(null);
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${accentSoftBg}`}
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Create your own category</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
