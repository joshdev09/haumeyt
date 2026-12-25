"use client";

import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type RefObject,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";
import { cn, playAsmrSfx } from "@/lib/utils";

export interface SearchInputWithDissolveProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "value" | "onChange" | "type"
  > {
  value: string;
  onValueChange: (nextValue: string) => void;
  onClear?: () => void;
  surface?: "light" | "dark";
  loading?: boolean;
  clearLabel?: string;
  containerClassName?: string;
  inputClassName?: string;
  iconClassName?: string;
  clearButtonClassName?: string;
  overlayClassName?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  playTypeSfx?: boolean;
}

export function SearchInputWithDissolve({
  value,
  onValueChange,
  onClear,
  surface = "light",
  loading = false,
  clearLabel = "Clear search",
  containerClassName,
  inputClassName,
  iconClassName,
  clearButtonClassName,
  overlayClassName,
  inputRef: externalRef,
  playTypeSfx = false,
  placeholder,
  onKeyDown,
  ...inputProps
}: SearchInputWithDissolveProps) {
  const prefersReducedMotion = useReducedMotion();
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedRef = externalRef ?? internalRef;

  const [dissolvingText, setDissolvingText] = useState<string | null>(null);
  const dissolveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dissolveTimerRef.current !== null) {
        window.clearTimeout(dissolveTimerRef.current);
        dissolveTimerRef.current = null;
      }
    };
  }, []);

  const handleClear = () => {
    playAsmrSfx("tap");
    const snapshot = value;

    if (dissolveTimerRef.current !== null) {
      window.clearTimeout(dissolveTimerRef.current);
      dissolveTimerRef.current = null;
    }

    if (snapshot && !prefersReducedMotion) {
      setDissolvingText(snapshot);
      dissolveTimerRef.current = window.setTimeout(() => {
        setDissolvingText(null);
        dissolveTimerRef.current = null;
      }, 210);
    } else {
      setDissolvingText(null);
    }

    onValueChange("");
    onClear?.();
    resolvedRef.current?.focus();
  };

  const isDark = surface === "dark";

  return (
    <div className={cn("relative w-full", containerClassName)}>
      <Search
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2",
          isDark ? "text-zinc-300" : "text-zinc-500",
          iconClassName
        )}
        strokeWidth={1.5}
      />

      <input
        ref={resolvedRef}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          if (dissolveTimerRef.current !== null) {
            window.clearTimeout(dissolveTimerRef.current);
            dissolveTimerRef.current = null;
          }
          if (dissolvingText !== null) {
            setDissolvingText(null);
          }
          if (playTypeSfx) {
            playAsmrSfx("type", true);
          }
          onValueChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        className={cn(
          "w-full outline-none transition placeholder:transition-opacity placeholder:duration-200",
          dissolvingText ? "placeholder:opacity-0" : "placeholder:opacity-100",
          inputClassName
        )}
        {...inputProps}
      />

      {/* Ghost text dissolve overlay on clear */}
      <AnimatePresence>
        {dissolvingText && !prefersReducedMotion && (
          <motion.span
            key="dissolve-ghost"
            aria-hidden="true"
            initial={{ opacity: 1, filter: "blur(0px)", scale: 1, x: 0 }}
            animate={{ opacity: 0, filter: "blur(6px)", scale: 0.97, x: 4 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "pointer-events-none absolute inset-y-0 right-11 left-10 flex items-center overflow-hidden whitespace-nowrap text-sm",
              isDark ? "text-white" : "text-zinc-950",
              overlayClassName
            )}
          >
            {dissolvingText}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Dissolving clear button / loading spinner */}
      <div className="pointer-events-none absolute inset-y-0 right-1 flex items-center justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          {loading ? (
            <motion.span
              key="search-loading"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, filter: "blur(3px)" }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, filter: "blur(0px)" }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, filter: "blur(3px)" }
              }
              transition={{
                duration: prefersReducedMotion ? 0.1 : 0.16,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none flex h-9 w-9 items-center justify-center"
            >
              <Loader2
                aria-hidden="true"
                className={cn(
                  "h-4 w-4 animate-spin",
                  isDark ? "text-emerald-300" : "text-zinc-600"
                )}
                strokeWidth={1.75}
              />
            </motion.span>
          ) : value.length > 0 ? (
            <motion.button
              key="search-clear"
              type="button"
              onClick={handleClear}
              aria-label={clearLabel}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, filter: "blur(3px)" }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, filter: "blur(0px)" }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, filter: "blur(3px)" }
              }
              transition={{
                duration: prefersReducedMotion ? 0.1 : 0.16,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={cn(
                "pointer-events-auto inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition",
                isDark
                  ? "text-zinc-300 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
                  : "text-zinc-600 hover:bg-zinc-200/75 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7B1113]",
                clearButtonClassName
              )}
            >
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
