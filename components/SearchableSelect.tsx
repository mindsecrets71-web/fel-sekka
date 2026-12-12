"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  LocateFixed,
  Search,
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
  options: SearchableSelectOption[];
  disabled?: boolean;
  isLocating?: boolean;
  locateDisabled?: boolean;
  message?: { kind: "success" | "error"; text: string } | null;
  onChange: (value: number | null) => void;
  onQueryChange: (query: string) => void;
  onLocate: () => void;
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
  options,
  disabled = false,
  isLocating = false,
  locateDisabled = false,
  message = null,
  onChange,
  onQueryChange,
  onLocate,
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const filteredOptions = useMemo(() => {
    const search = normalize(query);
    if (!search) return options;
    return options.filter((option) => normalize(option.label).includes(search));
  }, [options, query]);

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, []);

  function selectOption(option: SearchableSelectOption) {
    onChange(option.value);
    onQueryChange(option.label);
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-2 block text-sm font-bold text-gray-800">
        {label}
      </label>

      <div
        className={`flex min-h-14 items-center gap-2 rounded-xl border bg-white px-3 transition focus-within:ring-4 ${
          isOpen
            ? "border-teal-500 ring-teal-100"
            : "border-gray-200 focus-within:border-teal-500 focus-within:ring-teal-100"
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
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setIsOpen(true);
            if (value !== null) onChange(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
            if (event.key === "Enter" && isOpen && filteredOptions.length === 1) {
              event.preventDefault();
              selectOption(filteredOptions[0]);
            }
          }}
          className="min-w-0 flex-1 bg-transparent py-3 text-sm font-semibold text-gray-900 outline-none placeholder:font-normal placeholder:text-gray-400 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          aria-label={`تحديد ${label} باستخدام GPS`}
          disabled={disabled || locateDisabled || isLocating}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onLocate}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLocating ? (
            <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
          ) : (
            <LocateFixed aria-hidden="true" className="h-5 w-5" />
          )}
        </button>
        <button
          type="button"
          aria-label={isOpen ? "إغلاق قائمة المناطق" : "فتح قائمة المناطق"}
          aria-expanded={isOpen}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setIsOpen((open) => !open)}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
      </div>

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
                      ? "bg-teal-50 font-bold text-teal-800"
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
              لا توجد منطقة مطابقة.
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
    </div>
  );
}
