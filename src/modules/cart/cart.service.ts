import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { currentLang } from '../../common/utils/translation.util';
import { Product } from '../products/entities/product.entity';
import { resolvePricing, round2 } from '../products/pricing';
import { toProductView } from '../products/product-view';
import { mergeLines } from './cart-lines';
import { QuoteCartDto } from './dto/cart.dto';

export interface CartLineView {
  productId: string;
  slug: string;
  name: string;
  size: string | null;
  image: string;
  quantity: number;
  /** Pieces on the shelf right now. */
  available: number;
  unitPrice: number;
  effectivePrice: number;
  lineTotal: number;
}

export interface CartQuote {
  lines: CartLineView[];
  totalQuantity: number;
  /** What it would cost without discounts. */
  originalTotal: number;
  savings: number;
  total: number;
  /**
   * Quantities the shelf could not give (`to: 0` = gone). The browser updates
   * its cart and tells the shopper.
   */
  adjusted: { productId: string; name: string | null; to: number }[];
}

/** Prices browser-held carts. Nothing is stored or reserved. */
@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Product)
    private readonly products: Repository<Product>,
  ) {}

  async quote(dto: QuoteCartDto): Promise<CartQuote> {
    const requested = mergeLines(dto.items);
    const products = requested.length
      ? await this.products.find({
          where: { id: In(requested.map((l) => l.productId)), isActive: true },
          relations: { translations: true },
        })
      : [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const lang = currentLang();

    const lines: CartLineView[] = [];
    const adjusted: CartQuote['adjusted'] = [];
    let originalTotal = 0;

    for (const { productId, quantity } of requested) {
      const product = byId.get(productId);
      if (!product) {
        adjusted.push({ productId, name: null, to: 0 });
        continue;
      }
      const view = toProductView({ ...product, category: null }, lang);
      const given = Math.min(quantity, view.stock);
      if (given < quantity)
        adjusted.push({ productId, name: view.name, to: given });
      if (!given) continue;

      const pricing = resolvePricing(product);
      originalTotal += pricing.unitPrice * given;
      lines.push({
        productId,
        slug: view.slug,
        name: view.name,
        size: view.size,
        image: view.mainImage,
        quantity: given,
        available: view.stock,
        ...pricing,
        lineTotal: round2(pricing.effectivePrice * given),
      });
    }

    const total = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    return {
      lines,
      totalQuantity: lines.reduce((sum, l) => sum + l.quantity, 0),
      originalTotal: round2(originalTotal),
      savings: round2(originalTotal - total),
      total,
      adjusted,
    };
  }
}
