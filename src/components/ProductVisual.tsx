import { useState } from 'react';
import type { Product } from '../types';

interface ProductVisualProps {
  product: Pick<Product, 'name' | 'category' | 'sku' | 'imageUrl' | 'dimensions'>;
  className?: string;
}

export function ProductVisual({ product, className = '' }: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (product.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#F1EFEA] ${className}`}>
        <img
          src={product.imageUrl}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-[#EAE6DF] p-6 text-[#1C1B19] ${className}`}
    >
      <div className="flex items-center justify-between text-[11px] font-mono-tabular tracking-wider text-[#66625B]">
        <span>{product.sku}</span>
        <span>{product.category}</span>
      </div>

      <div className="my-auto flex flex-col items-center justify-center py-4">
        <div className="relative flex h-36 w-28 flex-col justify-between border border-[#1C1B19]/20 bg-[#FAF9F7] p-3.5 shadow-sm transition-transform duration-300 group-hover:-translate-y-0.5">
          <div className="h-px w-8 bg-[#1C1B19]/40" />
          <div className="space-y-1">
            <p className="font-display text-sm leading-tight font-semibold text-[#1C1B19]">
              {product.name}
            </p>
            <p className="text-[10px] text-[#66625B]">Edition 04</p>
          </div>
          <svg
            viewBox="0 0 64 24"
            className="h-5 w-full stroke-[#1C1B19]/35 fill-none"
            aria-hidden="true"
          >
            <rect x="1" y="4" width="18" height="16" strokeWidth="1.2" />
            <circle cx="34" cy="12" r="8" strokeWidth="1.2" />
            <line x1="48" y1="20" x2="62" y2="4" strokeWidth="1.2" />
          </svg>
        </div>
      </div>

      <div className="text-[11px] text-[#66625B] truncate">{product.dimensions}</div>
    </div>
  );
}
