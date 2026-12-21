"use client";

import { useEffect, useId, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { loadBuyers, matchBuyers, findBuyer, type Buyer, type BuyerSourceClient } from "../lib/buyers";

type Props = {
  value: string;
  onChange: (name: string) => void;
  /** Omit on forms without a contact field — suggestions then fill the name only. */
  contact?: string;
  onContactChange?: (contact: string) => void;
  className?: string;
  placeholder?: string;
  lang: "en" | "ta";
};

// Buyer-name input with suggestions from earlier income records. Free typing
// is never blocked; picking a suggestion fills the name AND the contact.
export default function BuyerAutocomplete({ value, onChange, contact, onContactChange, className, placeholder, lang }: Props) {
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  // Contact value this component filled in itself — cleared again if the
  // name is changed to someone else, so a stale number isn't saved.
  const autoContactRef = useRef<string | null>(null);
  const listId = useId();

  const aliveRef = useRef(true);
  // Cached promise: free when nothing changed; after a save invalidated the
  // cache, the next call refetches — so a form that stays open still picks
  // up the buyer it just saved.
  const refreshBuyers = () => {
    loadBuyers(supabase as unknown as BuyerSourceClient)
      .then((b) => aliveRef.current && setBuyers(b))
      .catch(() => {});
  };

  useEffect(() => {
    aliveRef.current = true;
    refreshBuyers();
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, []);

  const suggestions = open ? matchBuyers(buyers, value, 6) : [];
  const hasContactField = onContactChange !== undefined;

  const fillContact = (c: string | null) => {
    if (!hasContactField || !c) return;
    onContactChange!(c);
    autoContactRef.current = c;
  };

  const pick = (b: Buyer) => {
    onChange(b.name);
    fillContact(b.contact);
    setOpen(false);
    setActive(-1);
  };

  const handleChange = (next: string) => {
    onChange(next);
    setOpen(next.trim().length >= 1);
    setActive(-1);
    if (hasContactField && autoContactRef.current && contact === autoContactRef.current) {
      const match = findBuyer(buyers, next);
      if (!match || match.contact !== autoContactRef.current) {
        onContactChange!("");
        autoContactRef.current = null;
      }
    }
  };

  // Typed an exact saved name and left the contact empty → fill it in.
  const handleBlur = () => {
    if (!hasContactField || (contact ?? "").trim()) return;
    const match = findBuyer(buyers, value);
    if (match?.contact) fillContact(match.contact);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(matchBuyers(buyers, value, 6).length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && active >= 0 && suggestions[active]) {
      e.preventDefault();
      pick(suggestions[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="relative" ref={boxRef}>
      <input
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => {
          refreshBuyers();
          if (value.trim()) setOpen(true);
        }}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={suggestions.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className={className}
        data-testid="buyer-input"
      />
      {suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          data-testid="buyer-suggestions"
          className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-lg py-1"
        >
          {suggestions.map((b, i) => (
            <li
              key={b.name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown (not click) so the input's blur doesn't close the list first
              onMouseDown={(e) => {
                e.preventDefault();
                pick(b);
              }}
              onMouseEnter={() => setActive(i)}
              className={`min-h-[40px] px-3 py-2 flex items-center justify-between gap-3 cursor-pointer text-sm ${
                i === active ? "bg-green-50 dark:bg-green-900/30" : "hover:bg-gray-50 dark:hover:bg-slate-700"
              }`}
            >
              <span className="truncate text-gray-900 dark:text-gray-100">{b.name}</span>
              <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {b.contact || (lang === "ta" ? "எண் இல்லை" : "no phone")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
