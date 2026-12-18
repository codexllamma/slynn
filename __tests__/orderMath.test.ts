import { describe, expect, test, vi, beforeEach } from 'vitest';
import { calculateOrderTotals, computeCartSubTotal, parseNumber } from '../lib/orderMath';

const mocks = vi.hoisted(() => ({
  createOrderApi: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(async () => ({ accessToken: 'test-token' })),
}));

vi.mock('@/lib/auth', () => ({
  authOptions: {},
}));

vi.mock('@/lib/api', async () => {
  const actual = await import('../lib/api');
  return {
    ...actual,
    createOrderApi: mocks.createOrderApi,
  };
});

vi.mock('next/cache', () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock('@/lib/orderMath', async () => await import('../lib/orderMath'));

import { createMultiItemOrder } from '../app/actions';

describe('orderMath helpers', () => {
  test('parseNumber strips commas and handles invalid/empty inputs', () => {
    expect(parseNumber('42,600.00')).toBe(42600);
    expect(parseNumber(' 1,250.50 ')).toBe(1250.5);
    expect(parseNumber(500)).toBe(500);
    expect(parseNumber(NaN)).toBe(0);
    expect(parseNumber(undefined)).toBe(0);
    expect(parseNumber(null)).toBe(0);
    expect(parseNumber('')).toBe(0);
    expect(parseNumber('abc')).toBe(0);
  });

  test('calculateOrderTotals matches 42,600.00 + 5% GST = 44,730.00 and never yields NaN', () => {
    const totals = calculateOrderTotals(
      [{ quantity: '2', pricePerUnit: '21,300.00' }],
      { taxRate: 5, discount: 0, receivedAmount: 0 }
    );

    expect(totals).toEqual({
      subTotal: 42600,
      discount: 0,
      taxRate: 5,
      taxAmount: 2130,
      totalAmount: 44730,
      receivedAmount: 0,
      balance: 44730,
    });
  });

  test('computeCartSubTotal handles both existing items and inline new products', () => {
    const subTotal = computeCartSubTotal([
      { isNew: false, productId: 'p1', quantity: '2', price: '1,300.00' },
      {
        isNew: true,
        name: 'New Hoodie',
        basePrice: '2,000',
        variants: [
          { size: 'M', quantity: 10, price: 0 },
          { size: 'L', quantity: 10, price: '2,000' },
        ],
      },
    ]);

    expect(subTotal).toBe(42600);
  });
});

describe('createMultiItemOrder server action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createOrderApi.mockResolvedValue({ success: true, orderId: 'order-123' });
  });

  test('sanitizes comma-formatted numbers and forwards variantId, discount, and receivedAmount to Go API', async () => {
    const res = await createMultiItemOrder({
      channel: 'WHOLESALE',
      customerDetails: 'Acme Store',
      discount: '500',
      receivedAmount: '20,000',
      items: [
        {
          productId: 'prod-1',
          variantId: 'var-1',
          quantity: '10',
          pricePerUnit: '4,260.00',
        },
      ],
    });

    expect(res).toEqual({ success: true, orderId: 'order-123' });
    expect(mocks.createOrderApi).toHaveBeenCalledTimes(1);
    expect(mocks.createOrderApi).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'WHOLESALE',
        customerDetails: 'Acme Store',
        discount: 500,
        receivedAmount: 20000,
        taxRate: 5,
        items: [
          expect.objectContaining({
            isNew: false,
            productId: 'prod-1',
            variantId: 'var-1',
            quantity: 10,
            pricePerUnit: 4260,
          }),
        ],
      }),
      'test-token'
    );
  });

  test('normalizes inline new products cleanly', async () => {
    const res = await createMultiItemOrder({
      channel: 'OFFLINE_RETAIL',
      customerDetails: 'Walk-in',
      items: [
        {
          isNew: true,
          name: 'Wolf Tee',
          basePrice: '1,420.00',
          variants: [{ size: 'M', quantity: 30, price: 0 }],
        },
      ],
    });

    expect(res).toEqual({ success: true, orderId: 'order-123' });
    expect(mocks.createOrderApi).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            isNew: true,
            name: 'Wolf Tee',
            basePrice: 1420,
            variants: [{ size: 'M', quantity: 30, price: 1420 }],
          }),
        ],
      }),
      'test-token'
    );
  });

  test('returns validation error on empty items without calling backend', async () => {
    const res = await createMultiItemOrder({
      channel: 'ONLINE_RETAIL',
      items: [],
    });
    expect(res.success).toBe(false);
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(mocks.createOrderApi).not.toHaveBeenCalled();
  });
});
