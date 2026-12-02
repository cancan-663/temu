import type { ReactNode } from 'react';

type GlowColor = 'orange' | 'cyan' | 'emerald' | 'violet' | 'none';

const GLOW_STYLES: Record<GlowColor, string> = {
  orange: 'hover:border-orange-500/40',
  cyan: 'hover:border-cyan-400/40',
  emerald: 'hover:border-emerald-400/40',
  violet: 'hover:border-violet-400/40',
  none: '',
};

const TOP_HIGHLIGHT: Record<GlowColor, string> = {
  orange: 'from-orange-500/45 via-amber-400/20 to-transparent',
  cyan: 'from-cyan-400/45 via-sky-400/20 to-transparent',
  emerald: 'from-emerald-400/45 via-teal-400/20 to-transparent',
  violet: 'from-violet-400/45 via-fuchsia-400/20 to-transparent',
  none: 'from-slate-900/10 via-slate-900/5 to-transparent dark:from-white/15 dark:via-white/5 dark:to-transparent',
};

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  glow?: GlowColor;
  hoverable?: boolean;
}

export function GlassCard({
  children,
  className = '',
  glow = 'none',
  hoverable = false,
}: GlassCardProps) {
  return (
    <div
      className={`glass-panel relative rounded-2xl overflow-hidden ${
        hoverable ? 'glass-panel-hover' : ''
      } ${GLOW_STYLES[glow]} ${className}`}
    >
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r ${TOP_HIGHLIGHT[glow]}`}
      />
      {children}
    </div>
  );
}
