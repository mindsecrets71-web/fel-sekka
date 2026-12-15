"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  LocateFixed,
  Search,
  X,
} from "lucide-react";

export type SearchableSelectOption = {
  value: number;
  label: string;
};

type SearchableSelectProps = {
  id: string;
  label: string;
  placeholder: string;
  value: number | null;
  query: string;
  forceOpen?: boolean;
  isOpen: boolean;
  options: SearchableSelectOption[];
  disabled?: boolean;
  isLocating?: boolean;
  locateDisabled?: boolean;
  locateDisabledHint?: string;
  showLocateButton?: boolean;
  tone?: "teal" | "green" | "blue" | "neutral" | "error";
  hasGpsSuggestion?: boolean;
  emptyMessage?: string;
  message?: { kind: "success" | "error"; text: string } | null;
  onChange: (value: number | null) => void;
  onQueryChange: (query: string, source: "input" | "selection") => void;
  onOpenChange: (isOpen: boolean) => void;
  onLocate?: () => void;
  onClearGps?: () => void;
};

function normalize(value: string) {
  return value
    .toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .trim();
}

export default function SearchableSelect({
  id,
  label,
  placeholder,
  value,
  query,
  forceOpen = false,
  isOpen,
  options,
  disabled = false,
  isLocating = false,
  locateDisabled = false,
  locateDisabledHint,
  showLocateButton = true,
  tone = "teal",
  hasGpsSuggestion = false,
  emptyMessage = "لا توجد منطقة مطابقة.",
  message = null,
  onChange,
  onQueryChange,
  onOpenChange,
  onLocate,
  onClearGps,
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousForceOpen = useRef(false);
  const awaitingAreaSelection = hasGpsSuggestion && value === null;
  const showClearButton =
    value !== null || query.trim().length > 0 || hasGpsSuggestion;
  const toneClasses = {
    teal: {
      border: "border-teal-500",
      focusBorder: "focus-within:border-teal-500",
      ring: "ring-teal-100 focus-within:ring-teal-100",
      locate: "bg-teal-50 text-teal-700 hover:bg-teal-100",
      selected: "bg-teal-50 font-bold text-teal-800",
      inputText: "text-emerald-700",
      check: "text-emerald-600",
      helper: "text-emerald-700",
    },
    green: {
      border: "border-emerald-500",
      focusBorder: "focus-within:border-emerald-500",
      ring: "ring-emerald-100 focus-within:ring-emerald-100",
      locate: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
      selected: "bg-emerald-50 font-bold text-emerald-800",
      inputText: "text-emerald-700",
      check: "text-emerald-600",
      helper: "text-emerald-700",
    },
    blue: {
      border: "border-sky-500",
      focusBorder: "focus-within:border-sky-500",
      ring: "ring-sky-100 focus-within:ring-sky-100",
      locate: "bg-sky-50 text-sky-700 hover:bg-sky-100",
      selected: "bg-sky-50 font-bold text-sky-800",
      inputText: "text-sky-700",
      check: "text-sky-600",
      helper: "text-sky-700",
    },
    neutral: {
      border: "border-gray-300",
      focusBorder: "focus-within:border-gray-400",
      ring: "ring-gray-100 focus-within:ring-gray-100",
      locate: "bg-gray-100 text-gray-600 hover:bg-gray-200",
      selected: "bg-gray-100 font-bold text-gray-800",
      inputText: "text-gray-700",
      check: "text-gray-500",
      helper: "text-gray-600",
    },
    error: {
      border: "border-red-500",
      focusBorder: "focus-within:border-red-500",
      ring: "ring-red-100 focus-within:ring-red-100",
      locate: "bg-red-50 text-red-700 hover:bg-red-100",
      selected: "bg-red-50 font-bold text-red-800",
      inputText: "text-red-700",
      check: "text-red-600",
      helper: "text-red-700",
    },
  }[tone];

  const filteredOptions = useMemo(() => {
    if (awaitingAreaSelection) return options;
    const search = normalize(query);
    if (!search) return options;
    return options.filter((option) => normalize(option.label).includes(search));
  }, [awaitingAreaSelection, options, query]);

  useEffect(() => {
    if (forceOpen && !previousForceOpen.current) {
      onOpenChange(true);
    }
    previousForceOpen.current = forceOpen;
  }, [forceOpen, onOpenChange]);

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      if (isOpen && !containerRef.current?.contains(event.target as Node)) {
        onOpenChange(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [isOpen, onOpenChange]);

  function selectOption(option: SearchableSelectOption) {
    onChange(option.value);
    onQueryChange(option.label, "selection");
    onOpenChange(false);
  }

  function clearSelection() {
    if (hasGpsSuggestion) onClearGps?.();
    onChange(null);
    onQueryChange("", "input");
    onOpenChange(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-2 block text-sm font-bold text-gray-800">
        {label}
      </label>

      <div
        className={`flex min-h-14 items-center gap-2 rounded-xl border bg-white px-3 transition focus-within:ring-4 ${
          isOpen
            ? `${toneClasses.border} ${toneClasses.ring}`
            : tone === "green" || tone === "error"
              ? `${toneClasses.border} ${toneClasses.focusBorder} ${toneClasses.ring}`
              : `border-gray-200 ${toneClasses.focusBorder} ${toneClasses.ring}`
        }`}
      >
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-gray-400" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={`${id}-options`}
          value={awaitingAreaSelection ? "تم تحديد الموقع" : query}
          readOnly={awaitingAreaSelection}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => onOpenChange(true)}
          onChange={(event) => {
            onQueryChange(event.target.value, "input");
            onOpenChange(true);
            if (value !== null) onChange(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") onOpenChange(false);
            if (event.key === "Enter" && isOpen && filteredOptions.length === 1) {
              event.preventDefault();
              selectOption(filteredOptions[0]);
            }
          }}
          className={`min-w-0 flex-1 bg-transparent py-3 text-sm font-semibold outline-none placeholder:font-normal placeholder:text-gray-400 disabled:cursor-not-allowed ${
            awaitingAreaSelection ? toneClasses.inputText : "text-gray-900"
          }`}
        />
        {showClearButton && (
          <button
            type="button"
            aria-label={`مسح ${label}`}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearSelection}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
        {awaitingAreaSelection && (
          <Check
            aria-label="تم تحديد الموقع"
            className={`h-4 w-4 shrink-0 ${toneClasses.check}`}
          />
        )}
        {showLocateButton && (
          <button
            type="button"
            aria-label={`تحديد ${label} باستخدام GPS`}
            disabled={
              disabled || locateDisabled || isLocating || hasGpsSuggestion
            }
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onOpenChange(false);
              onLocate?.();
            }}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-50 ${toneClasses.locate}`}
          >
            {isLocating ? (
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
            ) : (
              <LocateFixed aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        )}
        <button
          type="button"
          aria-label={isOpen ? "إغلاق قائمة المناطق" : "فتح قائمة المناطق"}
          aria-expanded={isOpen}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onOpenChange(!isOpen)}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {awaitingAreaSelection && (
        <p className={`mt-1.5 text-xs font-medium ${toneClasses.helper}`}>
          تم جلب موقعك. اختر منطقتك من القائمة
        </p>
      )}

      {isOpen && !disabled && (
        <div
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm transition ${
                    isSelected
                      ? toneClasses.selected
                      : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span>{option.label}</span>
                  {isSelected && <Check aria-hidden="true" className="h-4 w-4" />}
                </button>
              );
            })
          ) : (
            <p className="px-3 py-4 text-center text-sm text-gray-500">
              {emptyMessage}
            </p>
          )}
        </div>
      )}

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${
            message.kind === "success" ? "text-emerald-700" : "text-red-700"
          }`}
        >
          {message.kind === "success" && (
            <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {message.text}
        </p>
      )}
      {locateDisabledHint && !isLocating && (
        <p className="mt-2 text-xs font-medium text-amber-700">
          {locateDisabledHint}
        </p>
      )}
    </div>
  );
}
