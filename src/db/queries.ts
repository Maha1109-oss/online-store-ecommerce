import { and, desc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { orderItems, orders, productReviews, products, users } from './schema.ts';

export type DbUser = typeof users.$inferSelect;
export type DbProduct = typeof products.$inferSelect;
export type DbOrder = typeof orders.$inferSelect;
export type DbOrderItem = typeof orderItems.$inferSelect;
export type DbProductReview = typeof productReviews.$inferSelect;

const DEFAULT_ADMIN_EMAIL = (
  process.env['ADMIN_EMAIL'] || 'rajusrinivasan1970@gmail.com'
).toLowerCase();

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400, options?: ErrorOptions) {
    super(message, options);
    this.statusCode = statusCode;
  }
}

const INITIAL_PRODUCTS = [
  {
    sku: 'KNS-LGT-01',
    name: 'Fluted Stoneware Table Lamp',
    slug: 'fluted-stoneware-table-lamp',
    category: 'Lighting',
    description:
      'Wheel-thrown ivory stoneware base with vertical fluting, fitted with a tailored natural Belgian linen drum shade and solid brass rotary dimmer.',
    materials: 'Kiln-fired stoneware, unbleached Belgian linen, brushed brass hardware',
    dimensions: '34 cm D × 48 cm H',
    priceCents: 32000,
    stockCount: 14,
    imageUrl: '/src/assets/images/prod_ceramic_lamp_1797256698008.jpg',
    isActive: true,
  },
  {
    sku: 'KNS-FRN-02',
    name: 'Joinery White Oak Side Stool',
    slug: 'joinery-white-oak-side-stool',
    category: 'Furniture',
    description:
      'Low architectural side stool crafted from sustainably harvested Japanese white oak using exposed mortise-and-tenon joinery finished in matte hardwax oil.',
    materials: 'Solid Japanese white oak, natural matte plant-oil finish',
    dimensions: '42 cm W × 32 cm D × 44 cm H',
    priceCents: 46000,
    stockCount: 8,
    imageUrl: '/src/assets/images/prod_oak_stool_1797256698296.jpg',
    isActive: true,
  },
  {
    sku: 'KNS-TBL-03',
    name: 'Charcoal Pour-Over Carafe Set',
    slug: 'charcoal-pour-over-carafe-set',
    category: 'Tableware',
    description:
      'Hand-ribbed matte black stoneware dripper, heat-retaining server carafe, and handleless tasting tumbler designed for unhurried morning rituals.',
    materials: 'Iron-rich matte black stoneware, raw unglazed rim detail',
    dimensions: '13 cm D × 21 cm H (600 ml)',
    priceCents: 13500,
    stockCount: 22,
    imageUrl: '/src/assets/images/prod_espresso_vessel_1797256699517.jpg',
    isActive: true,
  },
  {
    sku: 'KNS-DSK-04',
    name: 'Machined Brass Valet Tray',
    slug: 'machined-brass-valet-tray',
    category: 'Desk',
    description:
      'CNC-milled from a single billet of solid C360 architectural brass with three precision instrument flutes and a recessed catch-all well that patinates gracefully.',
    materials: 'Solid brushed architectural brass, micro-suede base pad',
    dimensions: '24 cm W × 14 cm D × 2.2 cm H',
    priceCents: 18500,
    stockCount: 19,
    imageUrl: '/src/assets/images/prod_brass_tray_1797256699434.jpg',
    isActive: true,
  },
  {
    sku: 'KNS-TXT-05',
    name: 'Heavy Belgian Linen Throw',
    slug: 'heavy-belgian-linen-throw',
    category: 'Textiles',
    description:
      'Loomed in Flanders from long-staple flax yarn in an unbleached oatmeal weave with delicate raw selvedge fringe for breathable year-round warmth.',
    materials: '100% heavy-weight 420 gsm Belgian flax linen',
    dimensions: '145 cm × 210 cm',
    priceCents: 21000,
    stockCount: 16,
    imageUrl: '/src/assets/images/prod_linen_throw_1797256699733.jpg',
    isActive: true,
  },
  {
    sku: 'KNS-PRT-06',
    name: 'Atelier Monograph Vol. 04',
    slug: 'atelier-monograph-vol-04',
    category: 'Print',
    description:
      'Clothbound architectural study examining shadow, timber joinery, and quiet domestic spaces across twelve residential studios. Numbered edition of 500.',
    materials: 'Smyth-sewn Munken Polar rough paper, raw linen hardcover',
    dimensions: '24 cm × 32 cm · 216 pages',
    priceCents: 8800,
    stockCount: 30,
    imageUrl: '',
    isActive: true,
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeededProducts(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const existing = await db.select({ id: products.id }).from(products).limit(1);
        if (existing.length === 0) {
          await db
            .insert(products)
            .values(INITIAL_PRODUCTS)
            .onConflictDoNothing({ target: products.sku });
        }
      } catch (error) {
        seedPromise = null;
        console.error('Product catalog initialization failed:', error);
        throw new Error('Failed to load product catalog.', { cause: error });
      }
    })();
  }
  return seedPromise;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName: string,
): Promise<DbUser> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const isPrimaryAdmin = normalizedEmail === DEFAULT_ADMIN_EMAIL;
    const safeName = displayName.trim() || normalizedEmail.split('@')[0] || 'Customer';

    const updateSet: {
      email: string;
      displayName: string;
      role?: string;
    } = {
      email: normalizedEmail,
      displayName: safeName,
    };
    if (isPrimaryAdmin) {
      updateSet.role = 'admin';
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: safeName,
        role: isPrimaryAdmin ? 'admin' : 'user',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: updateSet,
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to verify user account.', { cause: error });
  }
}

export interface DbProductWithRating extends DbProduct {
  averageRating: number;
  reviewCount: number;
}

export async function listProducts(filters?: {
  includeInactive?: boolean;
  category?: string;
  search?: string;
}): Promise<DbProductWithRating[]> {
  await ensureSeededProducts();
  try {
    const conditions = [];
    if (!filters?.includeInactive) {
      conditions.push(eq(products.isActive, true));
    }
    if (filters?.category && filters.category !== 'All') {
      conditions.push(eq(products.category, filters.category));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, term),
          ilike(products.description, term),
          ilike(products.category, term),
          ilike(products.sku, term),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await db
      .select()
      .from(products)
      .where(whereClause)
      .orderBy(products.id);

    const ratingRows = await db
      .select({
        productId: productReviews.productId,
        reviewCount: sql<number>`count(*)::int`,
        avgRating: sql<number>`coalesce(round(avg(${productReviews.rating})::numeric, 1)::float, 0)`,
      })
      .from(productReviews)
      .groupBy(productReviews.productId);

    const ratingMap = new Map(
      ratingRows.map((r) => [
        r.productId,
        { averageRating: Number(r.avgRating) || 0, reviewCount: Number(r.reviewCount) || 0 },
      ]),
    );

    return rows.map((p) => {
      const stats = ratingMap.get(p.id);
      return {
        ...p,
        averageRating: stats?.averageRating ?? 0,
        reviewCount: stats?.reviewCount ?? 0,
      };
    });
  } catch (error) {
    console.error('Database listProducts failed:', error);
    throw new Error('Unable to load products right now.', { cause: error });
  }
}

export async function getProductById(id: number): Promise<DbProduct | null> {
  await ensureSeededProducts();
  try {
    const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getProductById failed:', error);
    throw new Error('Unable to load product details.', { cause: error });
  }
}

export interface ProductInput {
  sku: string;
  name: string;
  category: string;
  description: string;
  materials: string;
  dimensions: string;
  priceCents: number;
  stockCount: number;
  imageUrl?: string;
  isActive?: boolean;
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export async function createProduct(input: ProductInput): Promise<DbProduct> {
  try {
    const slugBase = toSlug(input.name) || 'object';
    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const slug = `${slugBase}-${uniqueSuffix}`;

    const rows = await db
      .insert(products)
      .values({
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        slug,
        category: input.category.trim(),
        description: input.description.trim(),
        materials: input.materials.trim(),
        dimensions: input.dimensions.trim(),
        priceCents: input.priceCents,
        stockCount: input.stockCount,
        imageUrl: (input.imageUrl ?? '').trim(),
        isActive: input.isActive ?? true,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database createProduct failed:', error);
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === '23505'
    ) {
      throw new AppError('A product with that SKU already exists.', 409, { cause: error });
    }
    throw new Error('Unable to create product.', { cause: error });
  }
}

export async function updateProduct(
  id: number,
  input: Partial<ProductInput>,
): Promise<DbProduct | null> {
  try {
    const updates: Partial<typeof products.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.sku !== undefined) updates.sku = input.sku.trim().toUpperCase();
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.category !== undefined) updates.category = input.category.trim();
    if (input.description !== undefined) updates.description = input.description.trim();
    if (input.materials !== undefined) updates.materials = input.materials.trim();
    if (input.dimensions !== undefined) updates.dimensions = input.dimensions.trim();
    if (input.priceCents !== undefined) updates.priceCents = input.priceCents;
    if (input.stockCount !== undefined) updates.stockCount = input.stockCount;
    if (input.imageUrl !== undefined) updates.imageUrl = input.imageUrl.trim();
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const rows = await db
      .update(products)
      .set(updates)
      .where(eq(products.id, id))
      .returning();

    return rows[0] ?? null;
  } catch (error) {
    console.error('Database updateProduct failed:', error);
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === '23505'
    ) {
      throw new AppError('A product with that SKU already exists.', 409, { cause: error });
    }
    throw new Error('Unable to update product.', { cause: error });
  }
}

export async function deleteOrArchiveProduct(
  id: number,
): Promise<{ action: 'deleted' | 'archived'; product?: DbProduct }> {
  try {
    const existingOrders = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(eq(orderItems.productId, id))
      .limit(1);

    if (existingOrders.length > 0) {
      const archived = await db
        .update(products)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(products.id, id))
        .returning();
      if (!archived[0]) {
        throw new AppError('Product not found.', 404);
      }
      return { action: 'archived', product: archived[0] };
    }

    const deleted = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    if (!deleted[0]) {
      throw new AppError('Product not found.', 404);
    }
    return { action: 'deleted' };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database deleteOrArchiveProduct failed:', error);
    throw new Error('Unable to remove product.', { cause: error });
  }
}

export interface CreateOrderInput {
  userId: number;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostal: string;
  paymentMethod: string;
  items: { productId: number; quantity: number }[];
}

export interface OrderWithItems extends DbOrder {
  customerEmail?: string;
  customerName?: string;
  items: DbOrderItem[];
}

export async function createOrder(input: CreateOrderInput): Promise<OrderWithItems> {
  try {
    return await db.transaction(async (tx) => {
      const productIds = input.items.map((i) => i.productId);
      const dbProducts = await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      let subtotalCents = 0;
      const lineItemsToInsert: {
        productId: number;
        productName: string;
        productSku: string;
        unitPriceCents: number;
        quantity: number;
      }[] = [];

      for (const reqItem of input.items) {
        const product = productMap.get(reqItem.productId);
        if (!product || !product.isActive) {
          throw new AppError('One or more items in your bag are no longer available.', 400);
        }

        const updatedStock = await tx
          .update(products)
          .set({
            stockCount: sql`${products.stockCount} - ${reqItem.quantity}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, product.id),
              gte(products.stockCount, reqItem.quantity),
            ),
          )
          .returning({ id: products.id });

        if (updatedStock.length === 0) {
          throw new AppError(
            `Insufficient stock for ${product.name}. Only ${product.stockCount} available.`,
            409,
          );
        }

        subtotalCents += product.priceCents * reqItem.quantity;
        lineItemsToInsert.push({
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          unitPriceCents: product.priceCents,
          quantity: reqItem.quantity,
        });
      }

      const shippingCents = subtotalCents >= 25000 ? 0 : 1800;
      const totalCents = subtotalCents + shippingCents;
      const randomDigits = Math.floor(1000 + Math.random() * 9000);
      const timeSuffix = Date.now().toString().slice(-3);
      const orderNumber = `KNS-${timeSuffix}${randomDigits}`;

      const [createdOrder] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: input.userId,
          status: 'confirmed',
          subtotalCents,
          shippingCents,
          totalCents,
          shippingName: input.shippingName.trim(),
          shippingPhone: input.shippingPhone.trim(),
          shippingAddress: input.shippingAddress.trim(),
          shippingCity: input.shippingCity.trim(),
          shippingPostal: input.shippingPostal.trim(),
          paymentMethod: input.paymentMethod.trim() || 'card',
          trackingCode: '',
        })
        .returning();

      const insertedItems = await tx
        .insert(orderItems)
        .values(
          lineItemsToInsert.map((li) => ({
            orderId: createdOrder.id,
            ...li,
          })),
        )
        .returning();

      return {
        ...createdOrder,
        items: insertedItems,
      };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database createOrder failed:', error);
    throw new Error('Unable to place your order. Please try again.', { cause: error });
  }
}

async function attachItemsToOrders(orderRows: DbOrder[]): Promise<OrderWithItems[]> {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds))
    .orderBy(orderItems.id);

  const itemsByOrder = new Map<number, DbOrderItem[]>();
  for (const item of items) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  return orderRows.map((order) => ({
    ...order,
    items: itemsByOrder.get(order.id) ?? [],
  }));
}

export async function getOrdersForUser(userId: number): Promise<OrderWithItems[]> {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt));
    return await attachItemsToOrders(orderRows);
  } catch (error) {
    console.error('Database getOrdersForUser failed:', error);
    throw new Error('Unable to load order history.', { cause: error });
  }
}

export async function getOrderByNumber(
  orderNumber: string,
  userId: number,
  isAdmin: boolean,
): Promise<OrderWithItems | null> {
  try {
    const cleanNum = orderNumber.trim().toUpperCase();
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, cleanNum))
      .limit(1);

    const order = rows[0];
    if (!order) return null;
    if (!isAdmin && order.userId !== userId) {
      throw new AppError('Forbidden: You do not have access to this order.', 403);
    }
    const enriched = await attachItemsToOrders([order]);
    return enriched[0] ?? null;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database getOrderByNumber failed:', error);
    throw new Error('Unable to retrieve order details.', { cause: error });
  }
}

export async function getAllOrdersForAdmin(): Promise<OrderWithItems[]> {
  try {
    const rows = await db
      .select({
        order: orders,
        customerEmail: users.email,
        customerName: users.displayName,
      })
      .from(orders)
      .innerJoin(users, eq(orders.userId, users.id))
      .orderBy(desc(orders.createdAt));

    const enriched = await attachItemsToOrders(rows.map((r) => r.order));
    const userMap = new Map(
      rows.map((r) => [
        r.order.id,
        { email: r.customerEmail, name: r.customerName },
      ]),
    );

    return enriched.map((order) => ({
      ...order,
      customerEmail: userMap.get(order.id)?.email ?? '',
      customerName: userMap.get(order.id)?.name ?? '',
    }));
  } catch (error) {
    console.error('Database getAllOrdersForAdmin failed:', error);
    throw new Error('Unable to load store orders.', { cause: error });
  }
}

const VALID_STATUSES = new Set([
  'confirmed',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
]);

export async function updateOrderStatus(
  orderNumber: string,
  status: string,
  trackingCode?: string,
): Promise<OrderWithItems | null> {
  if (!VALID_STATUSES.has(status)) {
    throw new AppError('Invalid order status.', 400);
  }
  try {
    const cleanNum = orderNumber.trim().toUpperCase();
    const updatePayload: Partial<typeof orders.$inferInsert> = {
      status,
      updatedAt: new Date(),
    };
    if (trackingCode !== undefined) {
      updatePayload.trackingCode = trackingCode.trim();
    }

    const updated = await db
      .update(orders)
      .set(updatePayload)
      .where(eq(orders.orderNumber, cleanNum))
      .returning();

    if (!updated[0]) return null;
    const enriched = await attachItemsToOrders([updated[0]]);
    return enriched[0] ?? null;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database updateOrderStatus failed:', error);
    throw new Error('Unable to update order status.', { cause: error });
  }
}

export async function listUsersForAdmin(): Promise<DbUser[]> {
  try {
    return await db.select().from(users).orderBy(users.id);
  } catch (error) {
    console.error('Database listUsersForAdmin failed:', error);
    throw new Error('Unable to load users.', { cause: error });
  }
}

export async function updateUserRole(
  targetUserId: number,
  role: 'admin' | 'user',
  actingUserId: number,
): Promise<DbUser | null> {
  if (targetUserId === actingUserId && role !== 'admin') {
    throw new AppError('You cannot remove your own administrator role.', 400);
  }
  try {
    const rows = await db
      .update(users)
      .set({ role })
      .where(eq(users.id, targetUserId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database updateUserRole failed:', error);
    throw new Error('Unable to update user role.', { cause: error });
  }
}

export interface ProductReviewSummary {
  reviews: DbProductReview[];
  averageRating: number;
  reviewCount: number;
  distribution: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
}

function buildReviewSummary(reviews: DbProductReview[]): ProductReviewSummary {
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;

  for (const r of reviews) {
    sum += r.rating;
    if (r.rating >= 1 && r.rating <= 5) {
      const key = r.rating as 1 | 2 | 3 | 4 | 5;
      distribution[key] += 1;
    }
  }

  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0 ? Math.round((sum / reviewCount) * 10) / 10 : 0;

  return {
    reviews,
    averageRating,
    reviewCount,
    distribution,
  };
}

export async function getProductReviews(
  productId: number,
): Promise<ProductReviewSummary> {
  try {
    const rows = await db
      .select()
      .from(productReviews)
      .where(eq(productReviews.productId, productId))
      .orderBy(desc(productReviews.createdAt), desc(productReviews.id));
    return buildReviewSummary(rows);
  } catch (error) {
    console.error('Database getProductReviews failed:', error);
    throw new Error('Unable to load customer reviews.', { cause: error });
  }
}

export async function createProductReview(input: {
  productId: number;
  userId: number;
  reviewerName: string;
  rating: number;
  title: string;
  comment: string;
}): Promise<{ review: DbProductReview; summary: ProductReviewSummary }> {
  try {
    const prodRows = await db
      .select({ id: products.id, isActive: products.isActive })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);

    if (!prodRows[0] || !prodRows[0].isActive) {
      throw new AppError('Product not found.', 404);
    }

    const inserted = await db
      .insert(productReviews)
      .values({
        productId: input.productId,
        userId: input.userId,
        reviewerName: input.reviewerName.trim() || 'Verified Customer',
        rating: input.rating,
        title: input.title.trim(),
        comment: input.comment.trim(),
      })
      .returning();

    const summary = await getProductReviews(input.productId);
    return { review: inserted[0], summary };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database createProductReview failed:', error);
    throw new Error('Unable to save review right now.', { cause: error });
  }
}

export async function deleteProductReview(
  productId: number,
  reviewId: number,
  actingUserId: number,
  isAdmin: boolean,
): Promise<ProductReviewSummary> {
  try {
    const rows = await db
      .select()
      .from(productReviews)
      .where(
        and(
          eq(productReviews.id, reviewId),
          eq(productReviews.productId, productId),
        ),
      )
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      throw new AppError('Review not found.', 404);
    }
    if (!isAdmin && existing.userId !== actingUserId) {
      throw new AppError('Forbidden: You can only delete your own review.', 403);
    }

    await db.delete(productReviews).where(eq(productReviews.id, reviewId));
    return await getProductReviews(productId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database deleteProductReview failed:', error);
    throw new Error('Unable to delete review.', { cause: error });
  }
}
