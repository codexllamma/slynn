'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
  ApiError,
  type Channel,
  type CsvIngestResponse,
  type DBProbeResponse,
  type HealthResponse,
  type Order,
  type SyncResponse,
  addProductImageApi,
  createOrderApi,
  createProductApi,
  deleteProductImageApi,
  downloadCsvTemplate,
  getHealth,
  getOrders,
  ingestCsvApi,
  probeDatabase,
  syncSkuApi,
  triggerSyncApi,
  updateProductApi,
  updateVariantStockApi,
  uploadMediaApi,
} from '@/lib/api';
import { parseNumber } from '@/lib/orderMath';

export type OrderItemInput =
  | {
      isNew?: false;
      productId: string;
      variantId?: string;
      hsnSac?: string;
      quantity: number | string;
      unit?: string;
      pricePerUnit?: number | string;
      price?: number | string;
    }
  | {
      isNew: true;
      name: string;
      description?: string;
      category?: string;
      color?: string;
      printName?: string;
      imageUrls?: string[];
      basePrice?: number | string;
      hsnSac?: string;
      unit?: string;
      variants: Array<{
        size: string;
        quantity: number | string;
        price?: number | string;
      }>;
    };

async function getAccessToken(): Promise<string | undefined> {
  try {
    const session = await getServerSession(authOptions);
    return (session as any)?.accessToken as string | undefined;
  } catch {
    return undefined;
  }
}

function formatActionError(err: unknown): { error: string; code: string } {
  if (err instanceof ApiError) {
    return { error: err.message, code: err.code };
  }
  return {
    error: err instanceof Error ? err.message : 'Unexpected server error',
    code: 'API_ERROR',
  };
}

export async function checkBackendHealthAction(): Promise<{
  ok: boolean;
  health?: HealthResponse;
  error?: string;
  code?: string;
}> {
  try {
    const token = await getAccessToken();
    const health = await getHealth(token);
    return { ok: true, health };
  } catch (err) {
    return { ok: false, ...formatActionError(err) };
  }
}

export async function probeDatabaseAction(): Promise<{
  ok: boolean;
  result?: DBProbeResponse;
  error?: string;
  code?: string;
}> {
  try {
    const token = await getAccessToken();
    const result = await probeDatabase(token);
    if (result.connected) {
      revalidatePath('/');
    }
    return { ok: true, result };
  } catch (err) {
    return { ok: false, ...formatActionError(err) };
  }
}

export async function createMultiItemOrder(data: {
  channel: Channel;
  customerDetails?: string;
  receivedAmount?: number | string;
  discount?: number | string;
  taxRate?: number | string;
  items: OrderItemInput[];
}): Promise<{ success: boolean; orderId?: string; error?: string; code?: string }> {
  const { channel, customerDetails, items } = data;

  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, error: 'At least one item is required to create an order.', code: 'VALIDATION_ERROR' };
  }

  try {
    const normalizedItems = items.map((item) => {
      if (item.isNew) {
        const basePrice = Math.max(0, parseNumber(item.basePrice, 0));
        return {
          isNew: true as const,
          name: item.name.trim(),
          description: item.description,
          category: item.category,
          color: item.color,
          printName: item.printName,
          imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls.filter(Boolean) : [],
          basePrice,
          hsnSac: item.hsnSac,
          unit: item.unit || 'Pcs',
          variants: (Array.isArray(item.variants) ? item.variants : []).map((v) => ({
            size: (v.size || 'Free').trim() || 'Free',
            quantity: Math.max(0, Math.trunc(parseNumber(v.quantity, 0))),
            price: Math.max(0, parseNumber(v.price, 0) || basePrice),
          })),
        };
      }

      return {
        isNew: false as const,
        productId: item.productId,
        variantId: item.variantId,
        hsnSac: item.hsnSac,
        quantity: Math.max(0, Math.trunc(parseNumber(item.quantity, 0))),
        unit: item.unit || 'Pcs',
        pricePerUnit: Math.max(0, parseNumber(item.pricePerUnit ?? item.price, 0)),
      };
    });

    const token = await getAccessToken();
    const res = await createOrderApi(
      {
        channel,
        customerDetails: customerDetails || undefined,
        receivedAmount: Math.max(0, parseNumber(data.receivedAmount, 0)),
        discount: Math.max(0, parseNumber(data.discount, 0)),
        taxRate: parseNumber(data.taxRate, 5.0),
        items: normalizedItems,
      },
      token
    );

    revalidatePath('/');
    return { success: true, orderId: res.orderId || res.id || res.order?.id };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function fetchLedger(filters?: {
  searchTerm?: string;
  channel?: Channel | 'ALL';
}): Promise<Order[]> {
  try {
    const token = await getAccessToken();
    return await getOrders(filters, token);
  } catch {
    return [];
  }
}

export async function createProduct(data: {
  name: string;
  sku?: string;
  description?: string;
  category?: string;
  salesCategory?: Channel;
  color?: string;
  printName?: string;
  imageUrls?: string[];
  basePrice: number | string;
  variants: Array<{ size: string; stock: number | string; price?: number | string }>;
}): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const basePrice = Math.max(0, parseNumber(data.basePrice, 0));
    const token = await getAccessToken();
    await createProductApi(
      {
        name: data.name,
        sku: data.sku || undefined,
        description: data.description,
        category: data.category,
        salesCategory: data.salesCategory,
        color: data.color,
        printName: data.printName,
        imageUrls: data.imageUrls,
        basePrice,
        variants: data.variants.map((v) => ({
          size: v.size,
          stock: Math.max(0, Math.trunc(parseNumber(v.stock, 0))),
          price: Math.max(0, parseNumber(v.price, 0)) || basePrice,
        })),
      },
      token
    );
    revalidatePath('/');
    return { success: true };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function updateProductStock(
  variantId: string,
  newStock: number
): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const token = await getAccessToken();
    await updateVariantStockApi(variantId, Math.max(0, Math.trunc(parseNumber(newStock, 0))), token);
    revalidatePath('/');
    return { success: true };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function updateProduct(
  id: string,
  data: {
    name: string;
    sku?: string;
    description?: string;
    category?: string;
    salesCategory?: Channel;
    color?: string;
    printName?: string;
    basePrice: number;
  }
): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const token = await getAccessToken();
    await updateProductApi(
      id,
      {
        name: data.name,
        sku: data.sku || null,
        description: data.description,
        category: data.category,
        salesCategory: data.salesCategory,
        color: data.color,
        printName: data.printName,
        basePrice: Math.max(0, parseNumber(data.basePrice, 0)),
      },
      token
    );
    revalidatePath('/');
    return { success: true };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function uploadProductMediaAction(
  formData: FormData
): Promise<{ success: boolean; url?: string; error?: string; code?: string }> {
  try {
    const file = formData.get('file');
    if (!(file instanceof Blob)) {
      return { success: false, error: 'No file provided', code: 'VALIDATION_ERROR' };
    }
    const token = await getAccessToken();
    const filename = file instanceof File ? file.name : 'upload.jpg';
    const res = await uploadMediaApi(file, filename, token);
    return { success: true, url: res.url };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function addProductImageRecord(
  productId: string,
  url: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const token = await getAccessToken();
    await addProductImageApi(productId, url, false, token);
    revalidatePath('/');
    return { success: true };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function deleteProductImageRecord(
  imageId: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const token = await getAccessToken();
    await deleteProductImageApi(imageId, token);
    revalidatePath('/');
    return { success: true };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function triggerMarketplaceSyncAction(): Promise<{
  success: boolean;
  data?: SyncResponse;
  error?: string;
  code?: string;
}> {
  try {
    const token = await getAccessToken();
    const data = await triggerSyncApi(token);
    revalidatePath('/');
    return { success: true, data };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function syncProductSkuAction(sku: string): Promise<{
  success: boolean;
  data?: SyncResponse;
  error?: string;
  code?: string;
}> {
  try {
    const token = await getAccessToken();
    const data = await syncSkuApi(sku, token);
    revalidatePath('/');
    return { success: true, data };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function downloadCsvTemplateAction(): Promise<{
  success: boolean;
  csv?: string;
  error?: string;
  code?: string;
}> {
  try {
    const token = await getAccessToken();
    const csv = await downloadCsvTemplate(token);
    return { success: true, csv };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}

export async function ingestCsvAction(
  formData: FormData,
  dryRun: boolean
): Promise<{
  success: boolean;
  data?: CsvIngestResponse;
  error?: string;
  code?: string;
}> {
  try {
    const file = formData.get('file');
    if (!(file instanceof Blob)) {
      return { success: false, error: 'Please select a CSV file.', code: 'VALIDATION_ERROR' };
    }
    const token = await getAccessToken();
    const data = await ingestCsvApi(file, dryRun, token);
    if (!dryRun) {
      revalidatePath('/');
    }
    return { success: true, data };
  } catch (err) {
    return { success: false, ...formatActionError(err) };
  }
}
