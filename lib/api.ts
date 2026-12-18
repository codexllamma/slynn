export type Channel = 'ONLINE_RETAIL' | 'OFFLINE_RETAIL' | 'WHOLESALE';

export interface ProductVariant {
  id: string;
  productId: string;
  size: string;
  stock: number;
  price?: number | null;
}

export interface ProductImage {
  id: string;
  productId: string;
  url: string;
  isPrimary: boolean;
}

export interface Product {
  id: string;
  sku?: string | null;
  name: string;
  description?: string | null;
  category?: string | null;
  salesCategory: Channel;
  color?: string | null;
  printName?: string | null;
  imageUrl?: string | null;
  basePrice?: number | null;
  createdAt?: string;
  updatedAt?: string;
  variants: ProductVariant[];
  images: ProductImage[];
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  variantId?: string | null;
  hsnSac?: string | null;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  totalPrice: number;
  product?: Product;
}

export interface Invoice {
  id: string;
  orderId: string;
  invoiceNumber: string;
  issuedAt: string;
}

export interface Order {
  id: string;
  channel: Channel;
  subTotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  receivedAmount: number;
  balance: number;
  customerDetails?: string | null;
  orderDate: string;
  items: OrderItem[];
  invoice?: Invoice | null;
}

export interface Customer {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  createdAt?: string;
}

export interface DBHealthStatus {
  connected: boolean;
  latency_ms?: number;
  error?: string;
}

export interface ChannelHealthStatus {
  enabled?: boolean;
  valid?: boolean;
  connected?: boolean;
  session_valid?: boolean;
  status?: string;
  error?: string;
}

export interface HealthResponse {
  status: string;
  shadow_mode?: boolean;
  meesho_session_valid?: boolean;
  last_sync_at?: string | null;
  db?: DBHealthStatus;
  flipkart?: ChannelHealthStatus;
  meesho?: ChannelHealthStatus;
}

export interface DBProbeResponse {
  connected: boolean;
  latency_ms: number;
  recovered: boolean;
  error?: string;
}

export interface LoginResponse {
  token?: string;
  accessToken?: string;
  user?: {
    id?: string;
    email: string;
    name?: string;
  };
}

export interface DashboardSummary {
  totalRevenue: number;
  totalOrders: number;
  totalItemsSold: number;
  totalProducts: number;
  lowStockCount?: number;
}

export interface CsvIngestRowError {
  row: number;
  sku?: string;
  message?: string;
  error?: string;
  issue?: string;
}

export interface CsvIngestResponse {
  dry_run: boolean;
  total_rows?: number;
  valid_rows: number;
  error_rows: number;
  upserted_count?: number;
  synced_count?: number;
  shadow_mode?: boolean;
  errors: CsvIngestRowError[];
}

export interface SyncResponse {
  status?: string;
  shadow_mode?: boolean;
  synced_count?: number;
  failed_count?: number;
  sku?: string;
  message?: string;
  error?: string;
}

export type ApiErrorCode =
  | 'DATABASE_UNAVAILABLE'
  | 'BACKEND_UNREACHABLE'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'API_ERROR';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly details?: unknown;

  constructor(message: string, status: number, code: ApiErrorCode = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  public isDatabaseUnavailable(): boolean {
    return this.code === 'DATABASE_UNAVAILABLE' || this.status === 503;
  }

  public isBackendUnreachable(): boolean {
    return this.code === 'BACKEND_UNREACHABLE';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  accessToken?: string;
  isFormData?: boolean;
  cache?: RequestCache;
}

export function getApiBaseUrl(): string {
  const isServer = typeof window === 'undefined';
  const raw = isServer
    ? process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || ''
    : process.env.NEXT_PUBLIC_API_URL || '';
  return raw.replace(/\/+$/, '');
}

function getServerApiKey(): string {
  if (typeof window !== 'undefined') return '';
  return process.env.OMS_API_KEY || '';
}

function detectErrorCode(status: number, payload: any): ApiErrorCode {
  const errCode = String(payload?.code || payload?.error || '').toUpperCase();
  if (status === 503 || errCode.includes('DATABASE_UNAVAILABLE')) {
    return 'DATABASE_UNAVAILABLE';
  }
  if (status === 401 || status === 403) return 'UNAUTHORIZED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 400 || status === 422) return 'VALIDATION_ERROR';
  return 'API_ERROR';
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(
      'Backend API URL is not configured (set BACKEND_API_URL / NEXT_PUBLIC_API_URL).',
      0,
      'BACKEND_UNREACHABLE'
    );
  }

  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    ...(options.headers || {}),
  };

  if (!options.isFormData && options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const apiKey = getServerApiKey();
  if (apiKey && !headers['X-API-Key']) {
    headers['X-API-Key'] = apiKey;
  }

  if (options.accessToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${options.accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.isFormData
        ? (options.body as BodyInit)
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
      cache: options.cache ?? 'no-store',
    });
  } catch (err: any) {
    throw new ApiError(
      err?.message || 'Unable to reach Slyn backend service.',
      0,
      'BACKEND_UNREACHABLE',
      err
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : await response.text().catch(() => '');

  if (!response.ok) {
    const code = detectErrorCode(response.status, payload);
    const message =
      (typeof payload === 'object' && payload !== null && (payload.error || payload.message)) ||
      (typeof payload === 'string' && payload.trim()) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(String(message), response.status, code, payload);
  }

  return payload as T;
}

// --- Auth ---
export async function loginAdmin(email: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

// --- Health & DB Probe ---
export async function getHealth(accessToken?: string): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/api/v1/health', { accessToken });
}

export async function probeDatabase(accessToken?: string): Promise<DBProbeResponse> {
  return apiRequest<DBProbeResponse>('/api/v1/health/db-probe', {
    method: 'POST',
    accessToken,
  });
}

// --- Products ---
export async function getProducts(accessToken?: string): Promise<Product[]> {
  const res = await apiRequest<Product[] | { products?: Product[]; items?: Product[] }>('/api/v1/products', {
    accessToken,
  });
  if (Array.isArray(res)) return res;
  return res.products || res.items || [];
}

export interface CreateProductPayload {
  name: string;
  sku?: string;
  description?: string;
  category?: string;
  salesCategory?: Channel;
  color?: string;
  printName?: string;
  imageUrls?: string[];
  basePrice: number;
  variants: Array<{ size: string; stock: number; price?: number }>;
}

export async function createProductApi(payload: CreateProductPayload, accessToken?: string): Promise<Product> {
  return apiRequest<Product>('/api/v1/products', {
    method: 'POST',
    body: payload,
    accessToken,
  });
}

export interface UpdateProductPayload {
  name: string;
  sku?: string | null;
  description?: string;
  category?: string;
  salesCategory?: Channel;
  color?: string;
  printName?: string;
  basePrice: number;
}

export async function updateProductApi(
  id: string,
  payload: UpdateProductPayload,
  accessToken?: string
): Promise<Product> {
  return apiRequest<Product>(`/api/v1/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: payload,
    accessToken,
  });
}

export async function updateVariantStockApi(
  variantId: string,
  stock: number,
  accessToken?: string
): Promise<{ id: string; stock: number }> {
  return apiRequest<{ id: string; stock: number }>(
    `/api/v1/variants/${encodeURIComponent(variantId)}/stock`,
    {
      method: 'PATCH',
      body: { stock },
      accessToken,
    }
  );
}

// --- Media / Product Images ---
export async function uploadMediaApi(file: File | Blob, filename?: string, accessToken?: string): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append('file', file, filename || (file instanceof File ? file.name : 'upload.jpg'));
  return apiRequest<{ url: string }>('/api/v1/media/upload', {
    method: 'POST',
    body: formData,
    isFormData: true,
    accessToken,
  });
}

export async function addProductImageApi(
  productId: string,
  url: string,
  isPrimary = false,
  accessToken?: string
): Promise<ProductImage> {
  return apiRequest<ProductImage>(`/api/v1/products/${encodeURIComponent(productId)}/images`, {
    method: 'POST',
    body: { url, isPrimary },
    accessToken,
  });
}

export async function deleteProductImageApi(imageId: string, accessToken?: string): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/api/v1/products/images/${encodeURIComponent(imageId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

// --- Orders & Consignments ---
export async function getOrders(
  filters?: { searchTerm?: string; channel?: Channel | 'ALL' },
  accessToken?: string
): Promise<Order[]> {
  const params = new URLSearchParams();
  if (filters?.channel && filters.channel !== 'ALL') {
    params.set('channel', filters.channel);
  }
  if (filters?.searchTerm?.trim()) {
    params.set('search', filters.searchTerm.trim());
  }
  const qs = params.toString();
  const res = await apiRequest<Order[] | { orders?: Order[]; items?: Order[] }>(
    `/api/v1/orders${qs ? `?${qs}` : ''}`,
    { accessToken }
  );
  if (Array.isArray(res)) return res;
  return res.orders || res.items || [];
}

export interface CreateOrderPayload {
  channel: Channel;
  customerDetails?: string;
  receivedAmount?: number;
  discount?: number;
  taxRate?: number;
  items: Array<
    | {
        isNew?: false;
        productId: string;
        variantId?: string;
        hsnSac?: string;
        quantity: number;
        unit?: string;
        pricePerUnit: number;
      }
    | {
        isNew: true;
        name: string;
        description?: string;
        category?: string;
        color?: string;
        printName?: string;
        imageUrls?: string[];
        basePrice?: number;
        hsnSac?: string;
        unit?: string;
        variants: Array<{ size: string; quantity: number; price?: number }>;
      }
  >;
}

export async function createOrderApi(
  payload: CreateOrderPayload,
  accessToken?: string
): Promise<{ success?: boolean; orderId?: string; id?: string; order?: Order }> {
  return apiRequest<{ success?: boolean; orderId?: string; id?: string; order?: Order }>('/api/v1/orders', {
    method: 'POST',
    body: payload,
    accessToken,
  });
}

// --- Dashboard Summary ---
export async function getDashboardSummary(accessToken?: string): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>('/api/v1/dashboard/summary', { accessToken });
}

// --- Invoices ---
export async function getInvoiceByOrderId(orderId: string, accessToken?: string): Promise<Order | null> {
  try {
    const res = await apiRequest<Order | { order?: Order }>(`/api/v1/invoices/${encodeURIComponent(orderId)}`, {
      accessToken,
    });
    if (res && typeof res === 'object' && 'order' in res && res.order) {
      return res.order;
    }
    return res as Order;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

// --- Customers ---
export async function getCustomers(accessToken?: string): Promise<Customer[]> {
  const res = await apiRequest<Customer[] | { customers?: Customer[] }>('/api/v1/customers', { accessToken });
  if (Array.isArray(res)) return res;
  return res.customers || [];
}

// --- CSV Inventory Ingest ---
export async function downloadCsvTemplate(accessToken?: string): Promise<string> {
  return apiRequest<string>('/api/v1/inventory/ingest-csv/template', {
    method: 'GET',
    accessToken,
  });
}

export async function ingestCsvApi(
  file: File | Blob,
  dryRun: boolean,
  accessToken?: string
): Promise<CsvIngestResponse> {
  const formData = new FormData();
  formData.append('file', file, file instanceof File ? file.name : 'inventory.csv');
  return apiRequest<CsvIngestResponse>(`/api/v1/inventory/ingest-csv?dry_run=${dryRun ? 'true' : 'false'}`, {
    method: 'POST',
    body: formData,
    isFormData: true,
    accessToken,
  });
}

// --- Marketplace Sync ---
export async function triggerSyncApi(accessToken?: string): Promise<SyncResponse> {
  return apiRequest<SyncResponse>('/api/v1/sync/trigger', {
    method: 'POST',
    accessToken,
  });
}

export async function syncSkuApi(sku: string, accessToken?: string): Promise<SyncResponse> {
  return apiRequest<SyncResponse>(`/api/v1/sync/sku/${encodeURIComponent(sku)}`, {
    method: 'POST',
    accessToken,
  });
}
