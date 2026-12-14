import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  AppError,
  createOrder,
  createProduct,
  createProductReview,
  deleteOrArchiveProduct,
  deleteProductReview,
  getAllOrdersForAdmin,
  getOrderByNumber,
  getOrdersForUser,
  getProductById,
  getProductReviews,
  listProducts,
  listUsersForAdmin,
  updateOrderStatus,
  updateProduct,
  updateUserRole,
} from './src/db/queries.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function isValidImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function handleRouteError(res: express.Response, error: unknown, fallbackMessage: string) {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  const message = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: message });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.dbUser });
});

app.get('/api/products', async (req, res) => {
  try {
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const rows = await listProducts({ includeInactive: false, category, search });
    res.json({ products: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch products.');
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const product = await getProductById(id);
    if (!product || !product.isActive) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch product.');
  }
});

app.get('/api/products/:id/reviews', async (req, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const product = await getProductById(id);
    if (!product || !product.isActive) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const summary = await getProductReviews(id);
    res.json(summary);
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch product reviews.');
  }
});

app.post('/api/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rating = Number(body['rating']);
    const title = typeof body['title'] === 'string' ? body['title'].trim() : '';
    const comment = typeof body['comment'] === 'string' ? body['comment'].trim() : '';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
      return;
    }
    if (comment.length < 3 || comment.length > 1000) {
      res.status(400).json({
        error: 'Review comment must be between 3 and 1,000 characters.',
      });
      return;
    }
    if (title.length > 120) {
      res.status(400).json({ error: 'Review headline must be 120 characters or fewer.' });
      return;
    }

    const result = await createProductReview({
      productId: id,
      userId: req.dbUser!.id,
      reviewerName: req.dbUser!.displayName || req.dbUser!.email.split('@')[0] || 'Customer',
      rating,
      title,
      comment,
    });

    res.status(201).json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to submit review.');
  }
});

app.delete(
  '/api/products/:id/reviews/:reviewId',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const productId = Number.parseInt(req.params['id'] ?? '', 10);
      const reviewId = Number.parseInt(req.params['reviewId'] ?? '', 10);
      if (
        !Number.isFinite(productId) ||
        productId <= 0 ||
        !Number.isFinite(reviewId) ||
        reviewId <= 0
      ) {
        res.status(400).json({ error: 'Invalid product or review ID.' });
        return;
      }

      const summary = await deleteProductReview(
        productId,
        reviewId,
        req.dbUser!.id,
        req.dbUser!.role === 'admin',
      );
      res.json(summary);
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete review.');
    }
  },
);

app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawItems = Array.isArray(body['items']) ? body['items'] : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({ error: 'Your shopping bag is empty or exceeds item limit.' });
      return;
    }

    const parsedItems: { productId: number; quantity: number }[] = [];
    for (const entry of rawItems) {
      if (!entry || typeof entry !== 'object') {
        res.status(400).json({ error: 'Invalid order item format.' });
        return;
      }
      const itemObj = entry as Record<string, unknown>;
      const productId = Number(itemObj['productId']);
      const quantity = Number(itemObj['quantity']);
      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        quantity > 99
      ) {
        res.status(400).json({ error: 'Invalid item quantity or product reference.' });
        return;
      }
      parsedItems.push({ productId, quantity });
    }

    const shippingName = typeof body['shippingName'] === 'string' ? body['shippingName'].trim() : '';
    const shippingPhone = typeof body['shippingPhone'] === 'string' ? body['shippingPhone'].trim() : '';
    const shippingAddress = typeof body['shippingAddress'] === 'string' ? body['shippingAddress'].trim() : '';
    const shippingCity = typeof body['shippingCity'] === 'string' ? body['shippingCity'].trim() : '';
    const shippingPostal = typeof body['shippingPostal'] === 'string' ? body['shippingPostal'].trim() : '';
    const paymentMethod = typeof body['paymentMethod'] === 'string' ? body['paymentMethod'].trim() : 'card';

    if (
      !shippingName ||
      !shippingPhone ||
      !shippingAddress ||
      !shippingCity ||
      !shippingPostal
    ) {
      res.status(400).json({ error: 'Please complete all shipping address fields.' });
      return;
    }

    if (!['card', 'cod'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Unsupported payment method.' });
      return;
    }

    const order = await createOrder({
      userId: req.dbUser!.id,
      shippingName: shippingName.slice(0, 120),
      shippingPhone: shippingPhone.slice(0, 40),
      shippingAddress: shippingAddress.slice(0, 240),
      shippingCity: shippingCity.slice(0, 100),
      shippingPostal: shippingPostal.slice(0, 24),
      paymentMethod,
      items: parsedItems,
    });

    res.status(201).json({ order });
  } catch (error) {
    handleRouteError(res, error, 'Failed to place order.');
  }
});

app.get('/api/orders/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await getOrdersForUser(req.dbUser!.id);
    res.json({ orders: userOrders });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch orders.');
  }
});

app.get('/api/orders/:orderNumber', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = req.params['orderNumber'] ?? '';
    if (!orderNumber.trim()) {
      res.status(400).json({ error: 'Order number is required.' });
      return;
    }
    const order = await getOrderByNumber(
      orderNumber,
      req.dbUser!.id,
      req.dbUser!.role === 'admin',
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch order.');
  }
});

// Admin endpoints
app.get('/api/admin/products', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await listProducts({ includeInactive: true });
    res.json({ products: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load admin product catalog.');
  }
});

app.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const sku = typeof body['sku'] === 'string' ? body['sku'].trim() : '';
    const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
    const category = typeof body['category'] === 'string' ? body['category'].trim() : '';
    const description = typeof body['description'] === 'string' ? body['description'].trim() : '';
    const materials = typeof body['materials'] === 'string' ? body['materials'].trim() : '';
    const dimensions = typeof body['dimensions'] === 'string' ? body['dimensions'].trim() : '';
    const imageUrl = typeof body['imageUrl'] === 'string' ? body['imageUrl'].trim() : '';
    const priceCents = Number(body['priceCents']);
    const stockCount = Number(body['stockCount']);
    const isActive = body['isActive'] === undefined ? true : Boolean(body['isActive']);

    if (!sku || !name || !category || !description || !materials || !dimensions) {
      res.status(400).json({ error: 'All product specification fields are required.' });
      return;
    }
    if (!Number.isInteger(priceCents) || priceCents <= 0) {
      res.status(400).json({ error: 'Price must be a positive amount.' });
      return;
    }
    if (!Number.isInteger(stockCount) || stockCount < 0) {
      res.status(400).json({ error: 'Stock count must be zero or greater.' });
      return;
    }
    if (!isValidImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Image URL must be a valid HTTP(S) or asset path.' });
      return;
    }

    const product = await createProduct({
      sku,
      name,
      category,
      description,
      materials,
      dimensions,
      priceCents,
      stockCount,
      imageUrl,
      isActive,
    });
    res.status(201).json({ product });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create product.');
  }
});

app.patch('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const updates: Parameters<typeof updateProduct>[1] = {};

    if (typeof body['sku'] === 'string' && body['sku'].trim()) updates.sku = body['sku'];
    if (typeof body['name'] === 'string' && body['name'].trim()) updates.name = body['name'];
    if (typeof body['category'] === 'string' && body['category'].trim()) updates.category = body['category'];
    if (typeof body['description'] === 'string' && body['description'].trim()) updates.description = body['description'];
    if (typeof body['materials'] === 'string' && body['materials'].trim()) updates.materials = body['materials'];
    if (typeof body['dimensions'] === 'string' && body['dimensions'].trim()) updates.dimensions = body['dimensions'];
    if (typeof body['imageUrl'] === 'string') {
      if (!isValidImageUrl(body['imageUrl'].trim())) {
        res.status(400).json({ error: 'Image URL must be a valid HTTP(S) or asset path.' });
        return;
      }
      updates.imageUrl = body['imageUrl'];
    }
    if (body['priceCents'] !== undefined) {
      const priceCents = Number(body['priceCents']);
      if (!Number.isInteger(priceCents) || priceCents <= 0) {
        res.status(400).json({ error: 'Price must be a positive amount.' });
        return;
      }
      updates.priceCents = priceCents;
    }
    if (body['stockCount'] !== undefined) {
      const stockCount = Number(body['stockCount']);
      if (!Number.isInteger(stockCount) || stockCount < 0) {
        res.status(400).json({ error: 'Stock count must be zero or greater.' });
        return;
      }
      updates.stockCount = stockCount;
    }
    if (body['isActive'] !== undefined) {
      updates.isActive = Boolean(body['isActive']);
    }

    const updated = await updateProduct(id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update product.');
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const result = await deleteOrArchiveProduct(id);
    res.json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete product.');
  }
});

app.get('/api/admin/orders', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const allOrders = await getAllOrdersForAdmin();
    res.json({ orders: allOrders });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load orders.');
  }
});

app.patch('/api/admin/orders/:orderNumber', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const orderNumber = req.params['orderNumber'] ?? '';
    const body = req.body as Record<string, unknown>;
    const status = typeof body['status'] === 'string' ? body['status'].trim() : '';
    const trackingCode =
      typeof body['trackingCode'] === 'string' ? body['trackingCode'] : undefined;

    if (!status) {
      res.status(400).json({ error: 'Status is required.' });
      return;
    }
    const updated = await updateOrderStatus(orderNumber, status, trackingCode);
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update order status.');
  }
});

app.get('/api/admin/users', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const allUsers = await listUsersForAdmin();
    res.json({ users: allUsers });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load users.');
  }
});

app.patch('/api/admin/users/:id/role', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number.parseInt(req.params['id'] ?? '', 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const role = body['role'];
    if (role !== 'admin' && role !== 'user') {
      res.status(400).json({ error: 'Role must be admin or user.' });
      return;
    }
    const updated = await updateUserRole(id, role, req.dbUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update user role.');
  }
});

async function startServer() {
  const port = Number(process.env['PORT']) || 3000;

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
