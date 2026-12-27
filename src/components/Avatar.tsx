import React, { useState } from 'react';
import { getAvatarTone, getInitials } from '../lib/chatTypes';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-2xl',
};

export function Avatar({ name, src, size = 'md', className = '' }: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(src) && !imgError;

  if (showImage) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`shrink-0 rounded-full object-cover bg-slate-100 ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${SIZE_CLASSES[size]} ${getAvatarTone(name)} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
