import { apiFetch } from '@/services/api';

interface ApiEnvelope<T> {
  data: T;
}

export interface Product {
  id: string;
  category_id: string | null;
  code: string;
  barcode: string | null;
  /** Other barcodes of the same product (scans of any of them find it). */
  extra_barcodes: string[];
  name: string;
  description: string | null;
  product_type: string;
  unit: string;
  /** Absent for users without costs.read (the API strips it). */
  cost?: string;
  sale_price: string;
  tax_rate: string;
  tracks_stock: boolean;
  is_active: boolean;
  image_url: string | null;
  catalog_visible: boolean;
  catalog_featured: boolean;
  catalog_position: number;
  total_stock: string;
  minimum_stock: string;
  low_stock: boolean;
  out_of_stock: boolean;
  /** One row per warehouse and variant (null = product-level balance). */
  stock?: Array<{
    warehouse_id: string;
    variant_id: string | null;
    quantity: string;
  }>;
  product_category: {
    id: string;
    name: string;
    is_active: boolean;
  } | null;
  product_variant: Array<{
    id: string;
    label: string;
    sku_suffix: string | null;
    sort_order: number;
  }>;
  company: {
    currency: {
      id: string;
      code: string;
      name: string;
      symbol: string | null;
    };
  };
}

export interface ProductInput {
  code: string;
  barcode?: string;
  /** Replaces the whole list of extra barcodes when sent. */
  extraBarcodes?: string[];
  name: string;
  description?: string;
  categoryId?: string;
  productType?: 'PRODUCT' | 'SERVICE';
  unit?: string;
  cost?: number;
  salePrice: number;
  taxRate?: number;
  tracksStock?: boolean;
  isActive?: boolean;
  /** Publish in the online store on creation. */
  catalogVisible?: boolean;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  label: string;
  sku_suffix: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductVariantInput {
  label: string;
  skuSuffix?: string;
  sortOrder?: number;
}

/** Figures of the products page that can filter the catalog. */
export type ProductInsight =
  | 'LOW_STOCK'
  | 'OUT_OF_STOCK'
  | 'UNSOLD'
  | 'BELOW_COST';

export interface ProductInsightItem {
  id: string;
  name: string;
  unit: string;
  imageUrl: string | null;
  tracksStock: boolean;
  stock: string;
  sold: string;
  /** Owner-only. */
  revenue?: string;
}

export interface ProductInsights {
  periodDays: number;
  activeProducts: number;
  lowStock: number;
  outOfStock: number;
  unsold: number;
  /** Null for whoever cannot see costs. */
  owner: {
    invested: string;
    saleValue: string;
    withoutCost: number;
    belowCost: number;
  } | null;
  topSellers: ProductInsightItem[];
  restock: ProductInsightItem[];
  unsoldProducts: ProductInsightItem[];
}

/** Phone cases of one brand, optionally of one model. */
export interface CaseFilter {
  brand: string;
  model?: string;
}

export interface CaseBrand {
  brand: string;
  products: number;
  units: number;
  models: Array<{ model: string; products: number; units: number }>;
}

interface ProductPage {
  items: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export const productsService = {
  async list(params?: {
    search?: string;
    categoryId?: string;
    isActive?: boolean;
    insight?: ProductInsight;
    caseFilter?: CaseFilter;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    if (params?.isActive !== undefined) {
      query.set('isActive', String(params.isActive));
    }
    if (params?.insight) query.set('insight', params.insight);
    if (params?.caseFilter) {
      query.set('caseBrand', params.caseFilter.brand);
      if (params.caseFilter.model) {
        query.set('caseModel', params.caseFilter.model);
      }
    }
    query.set('page', String(params?.page ?? 1));
    query.set('limit', String(params?.limit ?? 20));
    return (
      await apiFetch<ApiEnvelope<ProductPage>>(`/products?${query.toString()}`)
    ).data;
  },
  async insights() {
    return (await apiFetch<ApiEnvelope<ProductInsights>>('/products/insights'))
      .data;
  },
  async caseModels() {
    return (await apiFetch<ApiEnvelope<CaseBrand[]>>('/products/case-models'))
      .data;
  },
  async get(id: string) {
    return (await apiFetch<ApiEnvelope<Product>>(`/products/${id}`)).data;
  },
  async findByBarcode(barcode: string) {
    return (
      await apiFetch<ApiEnvelope<Product>>(
        `/products/barcode/${encodeURIComponent(barcode)}`,
      )
    ).data;
  },
  async generateBarcode() {
    return (
      await apiFetch<ApiEnvelope<{ barcode: string }>>(
        '/products/barcode/generate',
        { method: 'POST' },
      )
    ).data;
  },
  async create(input: ProductInput) {
    return (
      await apiFetch<ApiEnvelope<Product>>('/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  async update(id: string, input: Partial<ProductInput>) {
    return (
      await apiFetch<ApiEnvelope<Product>>(`/products/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    ).data;
  },
  deactivate(id: string) {
    return apiFetch<ApiEnvelope<Product>>(`/products/${id}`, {
      method: 'DELETE',
    });
  },
  deletePermanently(id: string) {
    return apiFetch<ApiEnvelope<{ id: string; deleted: true }>>(
      `/products/${id}/permanent`,
      { method: 'DELETE' },
    );
  },
  async uploadImage(id: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return (
      await apiFetch<ApiEnvelope<{ id: string; imageUrl: string }>>(
        `/products/${id}/image`,
        { method: 'POST', body: formData },
      )
    ).data;
  },
  async removeImage(id: string) {
    return (
      await apiFetch<ApiEnvelope<{ id: string; imageUrl: null }>>(
        `/products/${id}/image`,
        { method: 'DELETE' },
      )
    ).data;
  },
  async listVariants(productId: string) {
    return (
      await apiFetch<ApiEnvelope<ProductVariant[]>>(
        `/products/${productId}/variants`,
      )
    ).data;
  },
  async createVariant(productId: string, input: ProductVariantInput) {
    return (
      await apiFetch<ApiEnvelope<ProductVariant>>(
        `/products/${productId}/variants`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
    ).data;
  },
  async updateVariant(
    productId: string,
    variantId: string,
    input: Partial<ProductVariantInput> & { isActive?: boolean },
  ) {
    return (
      await apiFetch<ApiEnvelope<ProductVariant>>(
        `/products/${productId}/variants/${variantId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
    ).data;
  },
  removeVariant(productId: string, variantId: string) {
    return apiFetch<ApiEnvelope<{ status: 'DEACTIVATED' | 'DELETED' }>>(
      `/products/${productId}/variants/${variantId}`,
      { method: 'DELETE' },
    );
  },
};
