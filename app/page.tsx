import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ApiError, getHealth, getOrders, getProducts, type HealthResponse, type Order, type Product } from '@/lib/api';
import { Dashboard } from '@/components/Dashboard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function Home() {
  const session = await getServerSession(authOptions).catch(() => null);
  const accessToken = (session as any)?.accessToken as string | undefined;

  let products: Product[] = [];
  let initialOrders: Order[] = [];
  let initialHealth: HealthResponse | null = null;
  let initialError: { code: string; message: string } | null = null;

  try {
    initialHealth = await getHealth(accessToken);
  } catch (err) {
    if (err instanceof ApiError) {
      initialError = { code: err.code, message: err.message };
    } else {
      initialError = { code: 'BACKEND_UNREACHABLE', message: 'Unable to reach Slyn backend service.' };
    }
  }

  const dbOffline = initialHealth?.db?.connected === false;

  if (!initialError && !dbOffline) {
    const [productsRes, ordersRes] = await Promise.allSettled([
      getProducts(accessToken),
      getOrders(undefined, accessToken),
    ]);

    if (productsRes.status === 'fulfilled') {
      products = productsRes.value;
    } else if (productsRes.reason instanceof ApiError) {
      initialError = { code: productsRes.reason.code, message: productsRes.reason.message };
    }

    if (ordersRes.status === 'fulfilled') {
      initialOrders = ordersRes.value;
    } else if (!initialError && ordersRes.reason instanceof ApiError) {
      initialError = { code: ordersRes.reason.code, message: ordersRes.reason.message };
    }
  }

  return (
    <main className="min-h-screen p-6 md:p-12">
      <Dashboard
        products={products}
        initialOrders={initialOrders}
        initialHealth={initialHealth}
        initialError={initialError}
      />
    </main>
  );
}
