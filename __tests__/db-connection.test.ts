import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApiError, getHealth, ingestCsvApi, probeDatabase } from '../lib/api';

describe('Backend API Client (Health, DB Probe & CSV Ingest)', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.BACKEND_API_URL = 'https://api.example.sslip.io';
    process.env.OMS_API_KEY = 'test-api-key';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fetches health status with X-API-Key header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'ok',
          shadow_mode: true,
          db: { connected: true, latency_ms: 12 },
          flipkart: { connected: true },
          meesho: { enabled: false, connected: false },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    global.fetch = fetchMock as any;

    const health = await getHealth();

    expect(health.status).toBe('ok');
    expect(health.shadow_mode).toBe(true);
    expect(health.db?.connected).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.sslip.io/api/v1/health',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ 'X-API-Key': 'test-api-key' }),
      })
    );
  });

  it('throws typed ApiError with DATABASE_UNAVAILABLE on 503', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'DATABASE_UNAVAILABLE', error: 'Postgres paused' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as any;

    await expect(getHealth()).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
  });

  it('throws typed ApiError with BACKEND_UNREACHABLE on network failure', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed')) as any;

    try {
      await getHealth();
      expect.unreachable('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).isBackendUnreachable()).toBe(true);
    }
  });

  it('probes database via POST /api/v1/health/db-probe', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ connected: true, latency_ms: 42, recovered: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as any;

    const result = await probeDatabase();
    expect(result).toEqual({ connected: true, latency_ms: 42, recovered: true });
  });

  it('runs CSV ingest dry_run and commit against /api/v1/inventory/ingest-csv', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          dry_run: true,
          total_rows: 2,
          valid_rows: 1,
          error_rows: 1,
          errors: [{ row: 3, sku: 'BAD-SKU', issue: 'stock_qty must be >= 0' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    global.fetch = fetchMock as any;

    const csvBlob = new Blob(['master_sku,title,stock_qty\nSKU-1,Tee,10\nBAD-SKU,Tee,-1\n'], {
      type: 'text/csv',
    });
    const res = await ingestCsvApi(csvBlob, true);

    expect(res.dry_run).toBe(true);
    expect(res.valid_rows).toBe(1);
    expect(res.error_rows).toBe(1);
    expect(res.errors[0].sku).toBe('BAD-SKU');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.sslip.io/api/v1/inventory/ingest-csv?dry_run=true',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
