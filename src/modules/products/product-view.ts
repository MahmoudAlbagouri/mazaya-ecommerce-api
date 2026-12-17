import { pickTranslation } from '../../common/utils/translation.util';
import type { Product } from './entities/product.entity';

/** A product as shoppers see it: one language, flat. */
export interface ProductView {
  id: string;
  slug: string;
  name: string;
  size: string | null;
  brand: string | null;
  summary: string | null;
  price: number;
  discountPrice: number | null;
  stock: number;
  isActive: boolean;
  mainImage: string;
  category: { id: string; slug: string; name: string } | null;
}

export interface ProductDetails extends ProductView {
  sku: string | null;
  description: string | null;
  gallery: string[];
}

export function toProductView(product: Product, lang: string): ProductView {
  const t = pickTranslation(product.translations, lang);
  return {
    id: product.id,
    slug: product.slug,
    name: t?.name ?? product.slug,
    size: t?.size ?? null,
    brand: t?.brand ?? null,
    summary: t?.summary ?? null,
    price: product.price,
    discountPrice: product.discountPrice,
    stock: Math.max(0, product.stock),
    isActive: product.isActive,
    mainImage: product.mainImage,
    category: product.category && {
      id: product.category.id,
      slug: product.category.slug,
      name:
        pickTranslation(product.category.translations, lang)?.name ??
        product.category.slug,
    },
  };
}

export function toProductDetails(
  product: Product,
  lang: string,
): ProductDetails {
  return {
    ...toProductView(product, lang),
    sku: product.sku,
    description:
      pickTranslation(product.translations, lang)?.description ?? null,
    gallery: product.gallery ?? [],
  };
}
