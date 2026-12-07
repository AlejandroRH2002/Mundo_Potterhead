import type { Product } from '@/types/product';
export const marketingService = {
  discount: (products: Product[]) => Math.max(0, ...products.filter(p => p.isOnSale && p.originalPrice && p.originalPrice > p.price).map(p => Math.floor((1 - p.price / (p.originalPrice ?? p.price)) * 100))),
};
