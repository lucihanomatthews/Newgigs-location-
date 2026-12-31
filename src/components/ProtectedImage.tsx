import React from 'react';

interface ProtectedImageProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  onError?: () => void;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export function ProtectedImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  containerClassName = 'relative h-full w-full overflow-hidden select-none',
  onError,
  onClick,
}: ProtectedImageProps) {
  return (
    <div
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={containerClassName}
      style={{ WebkitTouchCallout: 'none' }}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={onError}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`pointer-events-none select-none ${className}`}
      />
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 bg-transparent select-none"
      />
    </div>
  );
}
