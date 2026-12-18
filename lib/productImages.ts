/**
 * Verified e-commerce stock photo mapping for catalog products.
 * Keys are normalized via `name.trim().toLowerCase()`.
 */
export const PRODUCT_IMAGE_MAP: Record<string, string> = {
  'round neck blue': 'https://images.unsplash.com/photo-1666358070734-b9d6590278c9?auto=format&fit=crop&w=600&q=80',
  'round neck white': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=600&q=80',
  'round neck lavender': 'https://images.unsplash.com/photo-1795518608116-99f4c93157af?auto=format&fit=crop&w=600&q=80',
  'round neck black': 'https://images.pexels.com/photos/8532616/pexels-photo-8532616.jpeg?auto=compress&cs=tinysrgb&w=600',
  'round neck bottle green': 'https://images.unsplash.com/photo-1633966887768-64f9a867bdba?auto=format&fit=crop&w=600&q=80',
  'round neck maroon': 'https://images.unsplash.com/photo-1521498542256-5aeb47ba2b36?auto=format&fit=crop&w=600&q=80',
  'round neck red': 'https://images.unsplash.com/photo-1624373607006-348f61ea2d76?auto=format&fit=crop&w=600&q=80',
  'acid wash red': 'https://images.unsplash.com/photo-1575737132307-1fad104f1f67?auto=format&fit=crop&w=600&q=80',
  'acid wash green': 'https://images.unsplash.com/photo-1786418288602-6d3b5530ed3e?auto=format&fit=crop&w=600&q=80',
  'acid wash blue': 'https://images.unsplash.com/photo-1564584217132-2271feaeb3c5?auto=format&fit=crop&w=600&q=80',
  'oversize beige': 'https://images.unsplash.com/photo-1795436752704-a2ba0d53d91d?auto=format&fit=crop&w=600&q=80',
  'oversize off white': 'https://images.unsplash.com/photo-1666358084687-14347fbf364c?auto=format&fit=crop&w=600&q=80',
  'oversize lavender': 'https://images.unsplash.com/photo-1791942433219-ccd5cbef4946?auto=format&fit=crop&w=600&q=80',
  'oversize powder blue': 'https://images.unsplash.com/photo-1783746893600-fea62176f390?auto=format&fit=crop&w=600&q=80',
  'oversize white': 'https://images.unsplash.com/photo-1627225924765-552d49cf47ad?auto=format&fit=crop&w=600&q=80',
  'oversize olive green': 'https://images.unsplash.com/photo-1523381294911-8d3cead13475?auto=format&fit=crop&w=600&q=80',
  'oversize black': 'https://images.unsplash.com/photo-1789110854055-fc924935fd09?auto=format&fit=crop&w=600&q=80',
  'polo black': 'https://images.unsplash.com/photo-1563450222950-e325d26f4c71?auto=format&fit=crop&w=600&q=80',
  'polo charcoal': 'https://images.unsplash.com/photo-1586363090844-099253d6a1cb?auto=format&fit=crop&w=600&q=80',
  'sweatshirt black': 'https://images.unsplash.com/photo-1790270551004-6da2d3efd190?auto=format&fit=crop&w=600&q=80',
  'acid wash black': 'https://images.unsplash.com/photo-1628259748819-9bc7c7417fbb?auto=format&fit=crop&w=600&q=80',
  'round neck t shirt': 'https://images.unsplash.com/photo-1778671394516-8270eac13c42?auto=format&fit=crop&w=600&q=80',
  'blue shirt': 'https://images.unsplash.com/photo-1589310243389-96a5483213a8?auto=format&fit=crop&w=600&q=80',
};

const DEFAULT_FALLBACK_IMAGE = PRODUCT_IMAGE_MAP['round neck t shirt'];

/**
 * Resolves a real e-commerce apparel photo URL for a product by normalized name,
 * falling back to `existingImageUrl` (if non-SVG) or garment/color keyword matching.
 */
export function getProductImage(productName: string, existingImageUrl?: string): string {
  const normalized = (productName || '').trim().toLowerCase().replace(/\s+/g, ' ');

  if (normalized && PRODUCT_IMAGE_MAP[normalized]) {
    return PRODUCT_IMAGE_MAP[normalized];
  }

  if (existingImageUrl && !existingImageUrl.toLowerCase().endsWith('.svg')) {
    return existingImageUrl;
  }

  if (normalized.includes('sweatshirt')) return PRODUCT_IMAGE_MAP['sweatshirt black'];
  if (normalized.includes('polo') && normalized.includes('charcoal')) return PRODUCT_IMAGE_MAP['polo charcoal'];
  if (normalized.includes('polo')) return PRODUCT_IMAGE_MAP['polo black'];
  if (normalized.includes('shirt') && !normalized.includes('t shirt') && !normalized.includes('t-shirt')) {
    return PRODUCT_IMAGE_MAP['blue shirt'];
  }
  if (normalized.includes('lavender') || normalized.includes('lilac')) return PRODUCT_IMAGE_MAP['round neck lavender'];
  if (normalized.includes('maroon') || normalized.includes('burgundy')) return PRODUCT_IMAGE_MAP['round neck maroon'];
  if (normalized.includes('red')) return PRODUCT_IMAGE_MAP['round neck red'];
  if (normalized.includes('olive')) return PRODUCT_IMAGE_MAP['oversize olive green'];
  if (normalized.includes('green')) return PRODUCT_IMAGE_MAP['round neck bottle green'];
  if (normalized.includes('powder blue')) return PRODUCT_IMAGE_MAP['oversize powder blue'];
  if (normalized.includes('blue')) return PRODUCT_IMAGE_MAP['round neck blue'];
  if (normalized.includes('beige')) return PRODUCT_IMAGE_MAP['oversize beige'];
  if (normalized.includes('off white')) return PRODUCT_IMAGE_MAP['oversize off white'];
  if (normalized.includes('white')) return PRODUCT_IMAGE_MAP['round neck white'];
  if (normalized.includes('black')) return PRODUCT_IMAGE_MAP['round neck black'];

  return DEFAULT_FALLBACK_IMAGE;
}
