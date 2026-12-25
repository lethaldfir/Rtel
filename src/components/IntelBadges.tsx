import React from 'react';
import { Skull } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { cname } from '../services/rwData';

export function countryFlag(code: string | null | undefined): string {
  const cc = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '';
  const norm = cc === 'UK' ? 'GB' : cc;
  const first = 0x1f1e6 + (norm.charCodeAt(0) - 65);
  const second = 0x1f1e6 + (norm.charCodeAt(1) - 65);
  return String.fromCodePoint(first, second);
}

interface RansomGroupBadgeProps {
  name: string;
  onClick?: (ev: React.MouseEvent) => void;
  className?: string;
}

export const RansomGroupBadge: React.FC<RansomGroupBadgeProps> = ({
  name,
  onClick,
  className = ''
}) => {
  return (
    <Badge
      variant="default"
      className={`rounded-sm bg-red-600 text-white hover:bg-red-700 dark:bg-red-600/90 dark:hover:bg-red-600 border-transparent gap-1 ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      onClick={onClick}
    >
      <Skull className="size-3 shrink-0" />
      <span>{name}</span>
    </Badge>
  );
};

interface CountryFlagBadgeProps {
  code: string | null | undefined;
  showName?: boolean;
  className?: string;
}

export const CountryFlagBadge: React.FC<CountryFlagBadgeProps> = ({
  code,
  showName = false,
  className = ''
}) => {
  const cc = String(code || '').trim().toUpperCase();
  if (!cc) return null;
  const flag = countryFlag(cc);
  const fullName = cname(cc);

  if (showName) {
    return (
      <Badge
        variant="secondary"
        className={`rounded-sm gap-1.5 font-medium ${className}`}
        title={fullName}
      >
        {flag && (
          <span className="text-[13px] leading-none" aria-hidden="true">
            {flag}
          </span>
        )}
        <span>{fullName}</span>
      </Badge>
    );
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={`inline-flex h-5 shrink-0 items-center justify-center rounded-sm border border-border/60 bg-secondary px-1.5 text-[13px] leading-none transition-colors hover:bg-secondary/80 cursor-pointer ${className}`}
            title={fullName}
            aria-label={fullName}
            onClick={(ev) => ev.stopPropagation()}
          />
        }
      >
        <span aria-hidden="true">{flag || cc}</span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-auto px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 rounded-sm"
        onClick={(ev) => ev.stopPropagation()}
      >
        {flag && (
          <span className="text-sm leading-none" aria-hidden="true">
            {flag}
          </span>
        )}
        <span>{fullName}</span>
      </PopoverContent>
    </Popover>
  );
};
