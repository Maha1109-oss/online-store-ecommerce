export type UserRole = 'admin' | 'user';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  materials: string;
  dimensions: string;
  priceCents: number;
  stockCount: number;
  imageUrl: string;
  isActive: boolean;
  averageRating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  productSku: string;
  unitPriceCents: number;
  quantity: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  userId: number;
  customerEmail?: string;
  customerName?: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostal: string;
  paymentMethod: string;
  trackingCode: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface ProductReview {
  id: number;
  productId: number;
  userId: number;
  reviewerName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface ReviewSummary {
  reviews: ProductReview[];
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
