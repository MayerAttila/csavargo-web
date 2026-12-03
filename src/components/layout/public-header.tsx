import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

export function PublicHeader({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <header className={`flex min-h-11 items-center justify-between gap-3 ${className}`}>
      <Brand compactOnMobile className="min-h-11 min-w-11" />
      {children}
    </header>
  );
}
