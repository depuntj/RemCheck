import { cn } from 'cn';

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-display text-2xl font-semibold tracking-tight text-gold', className)}>
      RemCheck
    </span>
  );
}

/** The gold pucuk rebung border, as on the edge of a songket cloth. */
export function SongketBand({ className }: { className?: string }) {
  return <div aria-hidden className={cn('songket-band', className)} />;
}
