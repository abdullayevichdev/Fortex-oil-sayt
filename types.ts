export interface Product {
  id: string;
  name: string;
  category: 'Motor Oil' | 'Transmission Oil' | 'ATF' | 'Hydraulic Oil' | 'Antifreeze' | 'Oil Filter' | 'Air Filter' | 'Fuel Filter' | 'Washer Fluid';
  liters: string[];
  price_uzs: number[]; // Corresponds to liters index
  stock?: number[]; // Corresponds to liters index
  image_url: string;
  description: string;
  tags: string[];
  seo: {
    title: string;
    meta_description: string;
    /** Ruscha nom va tavsif (bo'sh bo'lsa katalogdagi tarjima ishlatiladi) */
    name_ru?: string;
    description_ru?: string;
  };
  reviews?: Review[];
  rating?: number;
  reviewCount?: number;
  telegram_bot?: {
    buy_button: boolean;
    status_sequence: string[];
    admin_notification: boolean;
    pdf_receipt: boolean;
    payment_card: string;
    user_data_required: string[];
  };
  sales?: number; // For admin stats
}

export interface CartItem {
  product: Product;
  selectedLiter: string;
  selectedPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  paymentMethod: 'cash' | 'card' | 'click' | 'payme';
  items: CartItem[];
  totalAmount: number;
  status: 'Pending' | 'Accepted' | 'Ready' | 'Cancelled';
  date: string;
  /** Onlayn to'lov holati (Click/Payme) */
  paymentStatus?: 'unpaid' | 'pending' | 'paid' | 'cancelled' | 'refunded';
}

export interface Booking {
  name: string;
  phone: string;
  carModel: string;
  serviceType: string;
  date: string;
}

export interface AdminStats {
  totalOrders: number;
  totalRevenue: number;
  topProducts: { name: string; sold: number }[];
}

export const CATEGORIES = {
  MOTOR_OIL: 'Motor Oil',
  TRANSMISSION: 'Transmission Oil',
  ATF: 'ATF',
  HYDRAULIC: 'Hydraulic Oil',
  ANTIFREEZE: 'Antifreeze',
  OIL_FILTER: 'Oil Filter',
  AIR_FILTER: 'Air Filter',
  FUEL_FILTER: 'Fuel Filter',
  WASHER_FLUID: 'Washer Fluid'
};

export const COMPANY_INFO = {
  address: "Namangan, O'zbekiston",
  location: { lat: 40.969778, lng: 71.732222 }, // 40°58'11.2"N 71°43'56.0"E
  phone: "+998 93 490 35 80",
  telegram: "https://t.me/Abdullayevich_design",
  instagram: "https://instagram.com/avazxanov_701",
  card: "9860 1701 1369 9921",
  email: "info@fortex.uz"
};

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  comment: string;
  date: string;
}
/** Admin paneldan o'zgartiriladigan sayt sozlamalari (Supabase: settings jadvali) */
export interface SiteSettings {
  phone: string;
  email: string;
  address: string;
  card_number: string;
  card_holder: string;
  telegram: string;
  instagram: string;
  working_hours: string;
  service_badges: string[];
}

export const DEFAULT_SETTINGS: SiteSettings = {
  phone: COMPANY_INFO.phone,
  email: COMPANY_INFO.email,
  address: COMPANY_INFO.address,
  card_number: COMPANY_INFO.card,
  card_holder: 'Fortex MCHJ',
  telegram: COMPANY_INFO.telegram,
  instagram: COMPANY_INFO.instagram,
  working_hours: 'Har kuni 09:00 – 20:00',
  service_badges: ['Tajribali ustalar', 'Tez va sifatli xizmat', 'Faqat original moylar'],
};

export interface BookingRecord {
  id: string;
  name: string;
  phone: string;
  carModel: string;
  serviceType: string;
  date: string;
  status: 'new' | 'confirmed' | 'done' | 'cancelled';
  createdAt: string;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  productName: string;
  userName: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt: string;
}

export interface OrderStatusInfo {
  orderId: string;
  status: Order['status'];
  total: number;
  createdAt: string;
  itemsCount: number;
  paymentMethod?: string;
  paymentStatus?: string;
}
