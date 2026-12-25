"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

export function PageTransition({ children, className }: PageTransitionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 10, filter: "blur(4px)" }
      }
      animate={
        prefersReducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, filter: "none" }
      }
      transition={{
        duration: prefersReducedMotion ? 0.14 : 0.3,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn("w-full min-w-0", className)}
    >
      {children}
    </motion.div>
  );
}
