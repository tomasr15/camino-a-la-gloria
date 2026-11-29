'use client';
import { useState } from 'react';
import type { Club } from '../../../supabase/functions/_shared/game/model';

export function clubInitials(name?: string) {
  return name?.split(' ').map(part => part[0]).slice(0, 3).join('') ?? '—';
}

// Official crest hotlinked from the provider; the initials stay as fallback
// when the club has no crest or the image cannot load.
export default function ClubCrest({ club, className, label }: { club?: Pick<Club, 'name' | 'crest'>; className: string; label?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const crest = club?.crest && failed !== club.crest ? club.crest : null;
  return <span className={className} data-crest={crest ? '' : undefined} {...(label ? { 'aria-label': label } : { 'aria-hidden': true })}>
    {/* eslint-disable-next-line @next/next/no-img-element -- remote crest at its own size, no optimization needed */}
    {crest ? <img src={crest} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(crest)}/> : clubInitials(club?.name)}
  </span>;
}
