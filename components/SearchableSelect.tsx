"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  searchTerms?: string[];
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
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function searchText(option: SearchableSelectOption) {
  return normalize(
    [option.label, ...(option.searchTerms ?? [])].join(" "),
  );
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
  message = null,
  onChange,
  onQueryChange,
  onOpenChange,
  onLocate,
  onClearGps,
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousForceOpen = useRef(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentOptions, setRecentOptions] = useState<SearchableSelectOption[]>([]);
  const [mobileSheetSize, setMobileSheetSize] = useState<{
    height: number;
    bottom: number;
  } | null>(null);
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
    return options.filter((option) => searchText(option).includes(search));
  }, [awaitingAreaSelection, options, query]);

  useEffect(() => {
    if (forceOpen && !previousForceOpen.current) {
      onOpenChange(true);
    }
    previousForceOpen.current = forceOpen;
  }, [forceOpen, onOpenChange]);

  useEffect(() => {
    if (typeof window === "undefined" || !isOpen) return;

    function updateMobileSheetSize() {
      if (!window.matchMedia("(max-width: 639px)").matches) {
        setMobileSheetSize(null);
        return;
      }
      const viewport = window.visualViewport;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportTop = viewport?.offsetTop ?? 0;
      setMobileSheetSize({
        height: Math.max(320, Math.round(viewportHeight * 0.78)),
        bottom: Math.max(0, window.innerHeight - viewportHeight - viewportTop),
      });
    }

    const timeoutId = window.setTimeout(updateMobileSheetSize, 0);
    window.visualViewport?.addEventListener("resize", updateMobileSheetSize);
    window.visualViewport?.addEventListener("scroll", updateMobileSheetSize);
    window.addEventListener("resize", updateMobileSheetSize);
    return () => {
      window.clearTimeout(timeoutId);
      window.visualViewport?.removeEventListener("resize", updateMobileSheetSize);
      window.visualViewport?.removeEventListener("scroll", updateMobileSheetSize);
      window.removeEventListener("resize", updateMobileSheetSize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const timeoutId = window.setTimeout(() => {
      try {
        const stored = JSON.parse(
          localStorage.getItem(`fel-sekka:recent-area:${id}`) ?? "[]",
        ) as unknown;
        if (!Array.isArray(stored)) return;
        const recentValues = stored.filter(
          (item): item is number => typeof item === "number",
        );
        setRecentOptions(
          recentValues
            .map((recentValue) =>
              options.find((option) => option.value === recentValue),
            )
            .filter((option): option is SearchableSelectOption => option !== undefined)
            .slice(0, 4),
        );
      } catch {
        localStorage.removeItem(`fel-sekka:recent-area:${id}`);
      }
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [id, options]);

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
    if (typeof window !== "undefined") {
      try {
        const key = `fel-sekka:recent-area:${id}`;
        const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
        const values = Array.isArray(stored)
          ? stored.filter((item): item is number => typeof item === "number")
          : [];
        localStorage.setItem(
          key,
          JSON.stringify([option.value, ...values.filter((value) => value !== option.value)].slice(0, 4)),
        );
      } catch {
        localStorage.removeItem(`fel-sekka:recent-area:${id}`);
      }
    }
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
          onFocus={() => {
            setActiveIndex(0);
            onOpenChange(true);
          }}
          onChange={(event) => {
            setActiveIndex(0);
            onQueryChange(event.target.value, "input");
            onOpenChange(true);
            if (value !== null) onChange(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") onOpenChange(false);
            if (event.key === "ArrowDown" && isOpen) {
              event.preventDefault();
              setActiveIndex((current) =>
                filteredOptions.length === 0 ? 0 : (current + 1) % filteredOptions.length,
              );
            }
            if (event.key === "ArrowUp" && isOpen) {
              event.preventDefault();
              setActiveIndex((current) =>
                filteredOptions.length === 0
                  ? 0
                  : (current - 1 + filteredOptions.length) % filteredOptions.length,
              );
            }
            if (
              (event.key === "Enter" || event.key === "Tab") &&
              isOpen &&
              filteredOptions.length > 0
            ) {
              event.preventDefault();
              selectOption(filteredOptions[Math.min(activeIndex, filteredOptions.length - 1)]);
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
        <>
          <button
            type="button"
            aria-label="إغلاق قائمة المناطق"
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 z-20 bg-slate-950/30 sm:hidden"
          />
          <div
            id={`${id}-options`}
            role="listbox"
            aria-label={label}
            style={
              mobileSheetSize
                ? {
                    height: `${mobileSheetSize.height}px`,
                    bottom: `${mobileSheetSize.bottom}px`,
                  }
                : undefined
            }
            className="fixed inset-x-3 bottom-3 z-30 max-h-[78dvh] overflow-y-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-2xl sm:absolute sm:inset-x-0 sm:bottom-auto sm:top-full sm:mt-2 sm:max-h-72 sm:rounded-xl"
          >
            {!query.trim() && recentOptions.length > 0 ? (
              <div className="mb-2">
                <p className="px-3 py-2 text-xs font-extrabold text-gray-500">
                  آخر المناطق التي اخترتها
                </p>
                {recentOptions.map((option) => (
                  <button
                    key={`recent-${option.value}`}
                    type="button"
                    role="option"
                    aria-selected={option.value === value}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(option)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm transition ${
                      option.value === value
                        ? toneClasses.selected
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block font-bold">{option.label}</span>
                    </span>
                    {option.value === value && <Check aria-hidden="true" className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            ) : null}

            {filteredOptions.length > 0 ? (
              <>
                <p className="px-3 py-2 text-xs font-extrabold text-gray-500">
                  محافظة السويس
                </p>
                {filteredOptions.map((option, index) => {
                  const isSelected = option.value === value;
                  const isActive = index === activeIndex;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectOption(option)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm transition ${
                        isSelected || isActive
                          ? toneClasses.selected
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block font-bold">{option.label}</span>
                      </span>
                      {(isSelected || isActive) && <Check aria-hidden="true" className="h-4 w-4" />}
                    </button>
                  );
                })}
              </>
            ) : (
              <p className="px-3 py-6 text-center text-sm font-semibold text-gray-500">
                لا توجد نتائج
              </p>
            )}
          </div>
        </>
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
