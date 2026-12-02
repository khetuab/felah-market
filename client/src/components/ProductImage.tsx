import { useState } from 'react';
import { optimizedUrl, srcSet } from '../lib/format';

export function ProductImage({ url, alt, width = 480, eager = false, className = '' }: { url?: string; alt: string; width?: number; eager?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = !url || failed ? '/fallback.svg' : optimizedUrl(url, width);
  return (
    <img src={src} srcSet={!url || failed ? undefined : srcSet(url)} sizes="(min-width:768px) 25vw, 50vw" alt={alt} width={width} height={width}
      loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} className={`aspect-square w-full bg-cream-100 object-cover ${className}`} />
  );
}
