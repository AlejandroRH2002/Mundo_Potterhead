import { z } from 'zod';
import {categories} from './catalogTaxonomy.ts';
export const oneSize = { slug: 'one', label: 'Única' };
const clothing = ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map(label => ({ slug: label.toLowerCase(), label }));
const footwear = Array.from({ length: 17 }, (_, index) => { const cm = 22 + index / 2; return { slug: String(cm), label: `${cm} cm` }; });
export const sizeTaxonomy = {
  clothing: [...clothing, oneSize], footwear: [...footwear, oneSize],
  accessories: [oneSize], toys: [oneSize], bags: [oneSize], jewelry:[oneSize], home:[oneSize], gifts:[oneSize], stationery:[oneSize], kitchen:[oneSize], other:[oneSize],
};
export type SizeCategory = keyof typeof sizeTaxonomy;
export function validSize(category: string, size: string): boolean { return category in sizeTaxonomy && sizeTaxonomy[category as SizeCategory].some(entry => entry.slug === size); }
export const skuInputSchema = z.object({ size: z.string().default('one') }).strict();
export const sizedSkuSchema = z.object({ category: z.enum(categories), size: z.string().default('one') }).strict().refine(value => validSize(value.category, value.size), 'La talla no pertenece a la categoría.');
export const sizeLabel = (size: string) => size === 'one' ? 'Única' : clothing.find(entry => entry.slug === size)?.label ?? `${size} cm`;

export type SizeOrder = 'asc' | 'desc';

export function compareSizes(a: string, b: string, category: SizeCategory, order: SizeOrder = 'asc'): number {
  const sizes = sizeTaxonomy[category];
  const rank = (size: string) => {
    const index = sizes.findIndex(entry => entry.slug === size);
    return index < 0 ? sizes.length : index;
  };
  const difference = rank(a) - rank(b) || a.localeCompare(b, 'es', { numeric: true });
  return order === 'asc' ? difference : -difference;
}
