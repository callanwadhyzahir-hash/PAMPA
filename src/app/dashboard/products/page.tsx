'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  Pencil,
  Power,
  Printer,
  Plus,
  Search,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';

import {
  BarcodeCameraDialog,
  PrintBarcodeLabelsDialog,
} from '@/components/barcode';
import {
  ErrorState,
  LoadingState,
  ProductImage,
  ProductImageUpload,
} from '@/components/pampa-ui';
import { CaseModelPicker } from '@/components/products/case-model-picker';
import {
  INSIGHT_LABELS,
  ProductInsightsPanel,
} from '@/components/products/product-insights';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { canSeeCosts } from '@/lib/permissions';
import { useBarcodeEntry } from '@/hooks/use-barcode-entry';
import { ApiError } from '@/services/api';
import {
  productCategoriesService,
  type ProductCategory,
  type ProductCategoryAttributeKind,
} from '@/services/catalog/product-categories.service';
import {
  productsService,
  type CaseFilter,
  type Product,
  type ProductInput,
  type ProductInsight,
} from '@/services/catalog/products.service';
import {
  stockService,
  type StockRow,
} from '@/services/inventory/stock.service';
import {
  warehousesService,
  type Warehouse,
} from '@/services/inventory/warehouses.service';
import { formatQuantity, unitLabel } from '@/lib/format';

interface VariantDraftRow {
  id?: string;
  label: string;
  skuSuffix: string;
  /** Desired stock of the variant in the selected warehouse. */
  stock: string;
}

/** Current quantities in one warehouse, keyed by variant id ('' = product level). */
type StockBaseline = Record<string, number>;

function buildBaseline(rows: StockRow[], warehouseId: string): StockBaseline {
  const baseline: StockBaseline = {};
  for (const row of rows) {
    if (row.warehouse_id !== warehouseId) continue;
    const key = row.variant_id ?? '';
    baseline[key] = (baseline[key] ?? 0) + Number(row.quantity);
  }
  return baseline;
}

/**
 * Variants carry their own stock unless the product already keeps a
 * product-level balance in that warehouse (simple loads made before variants)
 * and the user has not chosen to split it.
 */
function usesVariantStock(
  variantCount: number,
  baseline: StockBaseline,
  splitStock: boolean,
) {
  return variantCount > 0 && (splitStock || !((baseline[''] ?? 0) > 0));
}

/** Phone cases are loaded one row per model/color, each with its own stock. */
function isCaseCategory(category: ProductCategory | undefined) {
  return Boolean(category && /funda/i.test(category.name));
}

const ATTRIBUTE_KIND_DEFAULTS: Record<ProductCategoryAttributeKind, string[]> = {
  NONE: [],
  SIZE: ['S', 'M', 'L', 'XL'],
  VOLUME_ML: ['250ml', '500ml', '1000ml'],
  VOLUME_L: ['1L', '1.5L', '2L'],
  CUSTOM: [],
};

interface ProductForm {
  code: string;
  barcode: string;
  extraBarcodes: string[];
  name: string;
  description: string;
  categoryId: string;
  productType: 'PRODUCT' | 'SERVICE';
  unit: string;
  cost: string;
  salePrice: string;
  taxRate: string;
  tracksStock: boolean;
  isActive: boolean;
  stockQuantity: string;
  warehouseId: string;
}

const emptyForm: ProductForm = {
  code: '',
  barcode: '',
  extraBarcodes: [],
  name: '',
  description: '',
  categoryId: '',
  productType: 'PRODUCT',
  unit: 'UNIT',
  cost: '0',
  salePrice: '0',
  taxRate: '21',
  tracksStock: true,
  isActive: true,
  stockQuantity: '',
  warehouseId: '',
};

const SELECT_CLASS =
  'h-10 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground md:h-9 md:text-sm';

const UNIT_OPTIONS = [
  { value: 'UNIT', label: 'Unidad (u.)' },
  { value: 'KG', label: 'Kilogramo (kg)' },
  { value: 'G', label: 'Gramo (g)' },
  { value: 'L', label: 'Litro (l)' },
  { value: 'ML', label: 'Mililitro (ml)' },
  { value: 'M', label: 'Metro (m)' },
  { value: 'BOX', label: 'Caja' },
  { value: 'PACK', label: 'Pack' },
];

export default function ProductsPage() {
  const { user } = useAuthSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  // In edit mode stock fields only show once the current balances are known,
  // otherwise a save would compute adjustments against a wrong baseline.
  const [stockReady, setStockReady] = useState(true);
  // Whether a product-level balance gets replaced by per-variant quantities.
  const [splitStock, setSplitStock] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [insight, setInsight] = useState<ProductInsight | null>(null);
  const [caseFilter, setCaseFilter] = useState<CaseFilter | null>(null);
  // Only the first load replaces the whole page: later ones must not unmount
  // the search box while the user is typing.
  const [loadedOnce, setLoadedOnce] = useState(false);
  const latestLoad = useRef(0);
  // Bumped when products or stock change, so the figures reload.
  const [insightsVersion, setInsightsVersion] = useState(0);
  const catalogRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [detail, setDetail] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [printing, setPrinting] = useState<Product | null>(null);
  const [stagedImageFile, setStagedImageFile] = useState<File | null>(null);
  const [variantDraft, setVariantDraft] = useState<VariantDraftRow[]>([]);
  const [originalVariants, setOriginalVariants] = useState<
    Product['product_variant']
  >([]);
  // Bumped on every dialog open so ProductImageUpload (keyed by it) remounts
  // with a clean slate — otherwise a cancelled "new product" would leak its
  // staged preview/error into the next one.
  const [dialogSession, setDialogSession] = useState(0);

  const canCreate = user?.permissions.includes('products.create') ?? false;
  const canUpdate = user?.permissions.includes('products.update') ?? false;
  const canDelete = user?.permissions.includes('products.delete') ?? false;
  const showCosts = canSeeCosts(user);
  const canLoadStock =
    (user?.permissions.includes('stock.adjust') ||
      user?.permissions.includes('stock.receive')) ??
    false;

  const stockBaseline = buildBaseline(stockRows, form.warehouseId);

  function defaultWarehouseId() {
    return (warehouses.find((row) => row.is_main) ?? warehouses[0])?.id ?? '';
  }

  function prefillStock(rows: StockRow[], warehouseId: string) {
    const baseline = buildBaseline(rows, warehouseId);
    setForm((current) => ({
      ...current,
      warehouseId,
      stockQuantity: String(baseline[''] ?? 0),
    }));
    setVariantDraft((current) =>
      current.map((row) =>
        row.id ? { ...row, stock: String(baseline[row.id] ?? 0) } : row,
      ),
    );
  }

  async function load(nextPage = page) {
    const request = ++latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const [productPage, categoryRows] = await Promise.all([
        productsService.list({
          search: search.trim() || undefined,
          categoryId: categoryId || undefined,
          insight: insight ?? undefined,
          caseFilter: caseFilter ?? undefined,
          page: nextPage,
        }),
        productCategoriesService.list(),
      ]);
      // A slower answer to an older search must not replace a newer one.
      if (request !== latestLoad.current) return;
      setProducts(productPage.items);
      setPage(productPage.pagination.page);
      setPages(Math.max(productPage.pagination.pages, 1));
      setTotal(productPage.pagination.total);
      setCategories(categoryRows.filter((category) => category.is_active));
    } catch (reason) {
      if (request === latestLoad.current) setError(errorMessage(reason));
    } finally {
      if (request === latestLoad.current) {
        setLoading(false);
        setLoadedOnce(true);
      }
    }
  }

  useEffect(() => {
    // Warehouses only feed the initial-stock field; without access it hides.
    warehousesService
      .list()
      .then((rows) => setWarehouses(rows.filter((row) => row.is_active)))
      .catch(() => setWarehouses([]));
  }, []);

  useEffect(() => {
    // The pause lets a barcode scanner finish typing the whole code.
    const timer = window.setTimeout(() => void load(1), loadedOnce ? 250 : 0);
    return () => window.clearTimeout(timer);
    // Reloads when a filter changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, categoryId, insight, caseFilter]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, warehouseId: defaultWarehouseId() });
    setStockRows([]);
    setStockReady(true);
    setSplitStock(true);
    setStagedImageFile(null);
    setVariantDraft([]);
    setOriginalVariants([]);
    setError(null);
    setDialogSession((session) => session + 1);
    setOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      code: product.code,
      barcode: product.barcode ?? '',
      extraBarcodes: product.extra_barcodes ?? [],
      name: product.name,
      description: product.description ?? '',
      categoryId: product.category_id ?? '',
      productType:
        product.product_type === 'SERVICE' ? 'SERVICE' : 'PRODUCT',
      unit: product.unit,
      cost: product.cost ?? '0',
      salePrice: product.sale_price,
      taxRate: product.tax_rate,
      tracksStock: product.tracks_stock,
      isActive: product.is_active,
      stockQuantity: '',
      warehouseId: defaultWarehouseId(),
    });
    setStockRows([]);
    setStockReady(false);
    // Products that already had variants over a shared balance keep it until
    // the user asks to split; adding the first variant splits right away.
    setSplitStock(product.product_variant.length === 0);
    if (product.tracks_stock && canLoadStock) {
      const warehouseId = defaultWarehouseId();
      stockService
        .list({ productId: product.id })
        .then((rows) => {
          setStockRows(rows);
          prefillStock(rows, warehouseId);
          setStockReady(true);
        })
        .catch(() => setStockReady(false));
    }
    setStagedImageFile(null);
    setVariantDraft(
      product.product_variant.map((variant) => ({
        id: variant.id,
        label: variant.label,
        skuSuffix: variant.sku_suffix ?? '',
        stock: '',
      })),
    );
    setOriginalVariants(product.product_variant);
    setError(null);
    setDialogSession((session) => session + 1);
    setOpen(true);
  }

  function patchProductImage(id: string, imageUrl: string | null) {
    setProducts((current) =>
      current.map((product) =>
        product.id === id ? { ...product, image_url: imageUrl } : product,
      ),
    );
    setEditing((current) =>
      current && current.id === id
        ? { ...current, image_url: imageUrl }
        : current,
    );
    setDetail((current) =>
      current && current.id === id
        ? { ...current, image_url: imageUrl }
        : current,
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const input: ProductInput = {
      code: form.code,
      barcode: form.barcode || undefined,
      extraBarcodes: form.extraBarcodes,
      name: form.name,
      description: form.description || undefined,
      categoryId: form.categoryId || undefined,
      productType: form.productType,
      unit: form.unit,
      // Without costs.read the API ignores cost on update; new products start at 0.
      cost: showCosts ? Number(form.cost) : editing ? undefined : 0,
      salePrice: Number(form.salePrice),
      taxRate: Number(form.taxRate),
      tracksStock: form.productType === 'PRODUCT' && form.tracksStock,
      isActive: form.isActive,
    };
    try {
      const product = editing
        ? await productsService.update(editing.id, input)
        : await productsService.create(input);

      let imageError: string | null = null;
      if (!editing && stagedImageFile) {
        // Staged during create: the product didn't exist yet when the image
        // was picked, so the upload only happens now that it does.
        try {
          await productsService.uploadImage(product.id, stagedImageFile);
        } catch (reason) {
          imageError = `Producto guardado, pero no se pudo subir la imagen: ${errorMessage(reason)}`;
        }
      }

      const syncsStock =
        input.tracksStock && canLoadStock && stockReady && form.warehouseId;
      let variantError: string | null = null;
      let createdVariants: Array<{ row: VariantDraftRow; id: string }> = [];
      try {
        if (syncsStock) {
          await clearRemovedVariantStock(product.id, stockRows, originalVariants, variantDraft);
        }
        createdVariants = await saveVariants(
          product.id,
          originalVariants,
          variantDraft,
        );
      } catch (reason) {
        variantError = `Producto guardado, pero no se pudieron guardar las variantes: ${errorMessage(reason)}`;
      }

      let stockError: string | null = null;
      // A half-saved variant list would turn the split into missing units.
      if (syncsStock && !variantError) {
        try {
          await syncStock({
            productId: product.id,
            warehouseId: form.warehouseId,
            isNew: !editing,
            baseline: stockBaseline,
            perVariant: usesVariantStock(
              variantDraft.filter((row) => row.label.trim()).length,
              stockBaseline,
              splitStock,
            ),
            productQuantity: form.stockQuantity,
            variantRows: variantDraft,
            createdVariants,
          });
        } catch (reason) {
          stockError = `Producto guardado, pero no se pudo actualizar el stock: ${errorMessage(reason)}`;
        }
      }

      setInsightsVersion((version) => version + 1);
      setOpen(false);
      setEditing(null);
      setStagedImageFile(null);
      setVariantDraft([]);
      setOriginalVariants([]);
      await load(1);
      if (imageError || variantError || stockError) {
        setError(
          [imageError, variantError, stockError].filter(Boolean).join(' '),
        );
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  /** Shows in the catalog the products behind a figure; again to undo it. */
  function filterByInsight(next: ProductInsight | null) {
    setInsight(next);
    if (next) {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function openDetail(id: string) {
    setError(null);
    try {
      setDetail(await productsService.get(id));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function toggleActive(product: Product) {
    setError(null);
    try {
      if (product.is_active) {
        if (!window.confirm(`¿Desactivar ${product.name}?`)) return;
        await productsService.deactivate(product.id);
      } else {
        await productsService.update(product.id, { isActive: true });
      }
      setInsightsVersion((version) => version + 1);
      await load(page);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function deleteProduct(product: Product) {
    setError(null);
    const confirmed = window.confirm(
      `¿Eliminar definitivamente ${product.name}?\n\nSe borran también su stock, movimientos y variantes. No se puede deshacer.`,
    );
    if (!confirmed) return;
    try {
      await productsService.deletePermanently(product.id);
      setInsightsVersion((version) => version + 1);
      await load(products.length === 1 && page > 1 ? page - 1 : page);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  function money(product: Product, amount: string) {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: product.company.currency.code,
    }).format(Number(amount));
  }

  if (loading && !loadedOnce) {
    return <LoadingState label="Cargando productos" />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Productos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Catálogo, precios y estado de inventario.
          </p>
        </div>
        {canCreate ? (
          <Button data-tour="product-new-button" onClick={openCreate}>
            <Plus className="size-4" aria-hidden />
            Nuevo producto
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <ProductInsightsPanel
        refreshKey={insightsVersion}
        active={insight}
        onFilter={filterByInsight}
        onOpen={(id) => void openDetail(id)}
      />

      <Card ref={catalogRef} className="scroll-mt-20">
        <CardHeader className="border-b">
          <CardTitle>
            Catálogo{' '}
            <span className="text-sm font-normal text-muted-foreground">
              {total} {total === 1 ? 'producto' : 'productos'}
            </span>
          </CardTitle>
          {insight ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>
                Mostrando solo: <strong>{INSIGHT_LABELS[insight]}</strong>
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => filterByInsight(null)}
              >
                <X className="size-3.5" aria-hidden />
                Ver todos
              </Button>
            </div>
          ) : null}
          <CardDescription>
            Buscá por marca, modelo, color, SKU o código de barras. Por ejemplo:
            «16 pro max negra».
          </CardDescription>
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void load(1);
            }}
          >
            <label className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                className="pl-9"
                placeholder="Nombre, modelo, color, SKU o escanear código"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <select
              className="h-10 rounded-xl border border-input bg-card px-3 text-base md:h-9 md:text-sm"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setCaseFilter(null);
              }}
            >
              <option value="">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
          <div className="mt-2">
            <CaseModelPicker
              value={caseFilter}
              onChange={(next) => {
                setCaseFilter(next);
                if (next) setCategoryId('');
              }}
              refreshKey={insightsVersion}
            />
          </div>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <ErrorState
              title="No hay productos"
              description="Creá el primer producto o modificá los filtros."
            />
          ) : (
            <>
              <motion.div
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                initial="hidden"
                animate="visible"
                variants={{
                  visible: { transition: { staggerChildren: 0.03 } },
                }}
              >
                {products.map((product) => (
                  <motion.div
                    key={product.id}
                    variants={{
                      hidden: { opacity: 0, y: 12 },
                      visible: { opacity: 1, y: 0 },
                    }}
                    whileHover={{ y: -3 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
                  >
                    <button
                      type="button"
                      className="flex flex-1 flex-col text-left"
                      onClick={() => setDetail(product)}
                    >
                      <div className="relative">
                        <ProductImage
                          src={product.image_url}
                          alt={product.name}
                          size="xl"
                          fill
                          className="rounded-none border-0 border-b"
                        />
                        {!product.is_active ? (
                          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">
                            Inactivo
                          </span>
                        ) : null}
                        {product.tracks_stock && product.is_active && product.out_of_stock ? (
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 shadow-sm">
                            <AlertTriangle className="size-3" aria-hidden />
                            Sin stock
                          </span>
                        ) : null}
                        {product.tracks_stock && product.is_active && product.low_stock ? (
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700 shadow-sm">
                            <AlertTriangle className="size-3" aria-hidden />
                            Stock bajo
                          </span>
                        ) : null}
                        <span className="absolute bottom-2 right-2 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm">
                          {product.product_type === 'SERVICE'
                            ? 'Servicio'
                            : 'Producto'}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col gap-1 p-3">
                        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
                          {product.name}
                        </h3>
                        {product.product_variant.length > 0 ? (
                          <p className="line-clamp-2 text-xs">
                            {product.product_variant
                              .map((variant) => variant.label)
                              .join(' · ')}
                          </p>
                        ) : null}
                        <p className="text-xs text-muted-foreground">
                          SKU {product.code}
                          {product.barcode ? ` · ${product.barcode}` : ''}
                          {product.extra_barcodes?.length
                            ? ` · +${product.extra_barcodes.length} ${product.extra_barcodes.length === 1 ? 'código' : 'códigos'}`
                            : ''}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {product.product_category?.name ?? 'Sin categoría'}
                        </p>
                        <div className="mt-auto flex items-end justify-between pt-2">
                          <span className="text-base font-semibold">
                            {money(product, product.sale_price)}
                          </span>
                          {product.tracks_stock ? (
                            <span className="text-xs text-muted-foreground">
                              {formatQuantity(product.total_stock, product.unit)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border p-2">
                      {canUpdate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 basis-full"
                          onClick={() => openEdit(product)}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                          Editar
                        </Button>
                      ) : null}
                      {product.barcode ? (
                        <Button
                          size="icon"
                          variant="outline"
                          aria-label="Imprimir etiqueta"
                          title="Imprimir etiqueta"
                          onClick={() => setPrinting(product)}
                        >
                          <Printer className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                      {canDelete || canUpdate ? (
                        <Button
                          size="icon"
                          variant="outline"
                          aria-label={product.is_active ? 'Desactivar' : 'Activar'}
                          title={product.is_active ? 'Desactivar' : 'Activar'}
                          className={product.is_active ? undefined : 'text-emerald-700'}
                          onClick={() => void toggleActive(product)}
                        >
                          <Power className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          size="icon"
                          variant="outline"
                          aria-label="Eliminar definitivamente"
                          title="Eliminar definitivamente"
                          className="text-destructive hover:text-destructive"
                          onClick={() => void deleteProduct(product)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  </motion.div>
                ))}
              </motion.div>
              <div className="flex items-center justify-end gap-2 border-t pt-4">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => void load(page - 1)}
                >
                  Anterior
                </Button>
                <span className="text-sm text-muted-foreground">
                  Página {page} de {pages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= pages}
                  onClick={() => void load(page + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ProductDialog
        open={open}
        editing={editing}
        showCosts={showCosts}
        form={form}
        categories={categories}
        warehouses={canLoadStock && stockReady ? warehouses : []}
        stockBaseline={stockBaseline}
        splitStock={splitStock}
        onSplitStock={() => setSplitStock(true)}
        onWarehouseChange={(warehouseId) =>
          editing
            ? prefillStock(stockRows, warehouseId)
            : setForm((current) => ({ ...current, warehouseId }))
        }
        saving={saving}
        setForm={setForm}
        variantDraft={variantDraft}
        setVariantDraft={setVariantDraft}
        dialogSession={dialogSession}
        onFileStaged={setStagedImageFile}
        onImageUploaded={(imageUrl) =>
          editing && patchProductImage(editing.id, imageUrl)
        }
        onImageRemoved={() => editing && patchProductImage(editing.id, null)}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onSubmit={save}
      />

      <Dialog open={Boolean(detail)} onOpenChange={() => setDetail(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>
              SKU {detail?.code} · {detail?.product_type}
            </DialogDescription>
          </DialogHeader>
          {detail ? (
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div className="col-span-2 flex justify-center">
                <ProductImage
                  src={detail.image_url}
                  alt={detail.name}
                  size="xl"
                  expandable
                />
              </div>
              <Detail label="Precio" value={money(detail, detail.sale_price)} />
              {showCosts && detail.cost !== undefined ? <Detail label="Costo" value={money(detail, detail.cost)} /> : null}
              <Detail label="Impuesto" value={`${detail.tax_rate}%`} />
              <Detail label="Unidad" value={unitLabel(detail.unit)} />
              <Detail label="Stock total" value={detail.total_stock} />
              <Detail label="Stock mínimo" value={detail.minimum_stock} />
              {detail.tracks_stock && detail.product_variant.length > 0 ? (
                <VariantStockDetail key={detail.id} product={detail} />
              ) : null}
              <div className="col-span-2">
                <dt className="text-muted-foreground">Descripción</dt>
                <dd>{detail.description ?? 'Sin descripción'}</dd>
              </div>
            </dl>
          ) : null}
          {detail && canUpdate ? (
            <DialogFooter>
              <Button
                className="h-11 sm:h-9"
                onClick={() => {
                  const product = detail;
                  setDetail(null);
                  openEdit(product);
                }}
              >
                <Pencil className="size-3.5" aria-hidden />
                Editar producto
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>

      {printing ? (
        <PrintBarcodeLabelsDialog
          open={Boolean(printing)}
          onOpenChange={(next) => !next && setPrinting(null)}
          barcode={printing.barcode ?? ''}
          productName={printing.name}
          sku={printing.code}
          price={money(printing, printing.sale_price)}
        />
      ) : null}
    </main>
  );
}

function ProductDialog({
  open,
  editing,
  showCosts,
  form,
  categories,
  warehouses,
  stockBaseline,
  splitStock,
  onSplitStock,
  onWarehouseChange,
  saving,
  setForm,
  variantDraft,
  setVariantDraft,
  dialogSession,
  onFileStaged,
  onImageUploaded,
  onImageRemoved,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: Product | null;
  showCosts: boolean;
  form: ProductForm;
  categories: ProductCategory[];
  warehouses: Warehouse[];
  stockBaseline: StockBaseline;
  splitStock: boolean;
  onSplitStock: () => void;
  onWarehouseChange: (warehouseId: string) => void;
  saving: boolean;
  setForm: React.Dispatch<React.SetStateAction<ProductForm>>;
  variantDraft: VariantDraftRow[];
  setVariantDraft: React.Dispatch<React.SetStateAction<VariantDraftRow[]>>;
  dialogSession: number;
  onFileStaged: (file: File | null) => void;
  onImageUploaded: (imageUrl: string) => void;
  onImageRemoved: () => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => Promise<void>;
}) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  function field<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const selectedCategory = categories.find(
    (category) => category.id === form.categoryId,
  );
  const caseCategory = isCaseCategory(selectedCategory);
  const sizedCategory = Boolean(
    selectedCategory && selectedCategory.attribute_kind !== 'NONE',
  );
  const showVariants =
    form.productType === 'PRODUCT' || variantDraft.length > 0;
  const stockEnabled =
    form.productType === 'PRODUCT' && form.tracksStock && warehouses.length > 0;
  const stockPerVariant =
    stockEnabled &&
    usesVariantStock(variantDraft.length, stockBaseline, splitStock);
  const unsplitStock = stockBaseline[''] ?? 0;
  const variantStockTotal = variantDraft.reduce(
    (sum, row) => sum + (row.label.trim() ? Number(row.stock) || 0 : 0),
    0,
  );

  function changeCategory(categoryId: string) {
    field('categoryId', categoryId);
    const category = categories.find((item) => item.id === categoryId);
    if (!category) return;
    if (category.attribute_kind === 'NONE') {
      if (isCaseCategory(category)) {
        setVariantDraft((current) =>
          current.length > 0 ? current : [{ label: '', skuSuffix: '', stock: '' }],
        );
      }
      return;
    }
    setVariantDraft((current) => {
      if (current.length > 0) return current;
      const options = category.product_category_attribute_option.length
        ? category.product_category_attribute_option.map((option) => option.label)
        : ATTRIBUTE_KIND_DEFAULTS[category.attribute_kind];
      return options.map((label) => ({ label, skuSuffix: '', stock: '' }));
    });
  }

  const barcodeEntry = useBarcodeEntry({
    value: form.barcode,
    onScan: (barcode) => field('barcode', barcode),
    inputRef: barcodeInputRef,
  });

  async function generateBarcode() {
    setGenerating(true);
    setBarcodeError(null);
    try {
      const { barcode } = await productsService.generateBarcode();
      field('barcode', barcode);
    } catch (reason) {
      setBarcodeError(errorMessage(reason));
    } finally {
      setGenerating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[100dvh] max-h-[100dvh] max-w-none flex-col gap-0 rounded-none p-0 sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl sm:rounded-3xl">
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="border-b border-border/70 px-4 pb-3 pr-12 pt-4 sm:px-5 sm:pt-5">
            <DialogTitle>
              {editing ? 'Editar producto' : 'Nuevo producto'}
            </DialogTitle>
            <DialogDescription>
              Precios expresados en la moneda base de la empresa.
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain px-4 py-4 sm:grid-cols-2 sm:px-5">
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">
                Imagen del producto
              </span>
              <ProductImageUpload
                key={dialogSession}
                productId={editing?.id}
                value={editing?.image_url}
                productName={form.name || 'Producto'}
                onFileStaged={onFileStaged}
                onUploaded={onImageUploaded}
                onRemoved={onImageRemoved}
              />
            </div>
            <Field label="Nombre">
              <Input
                required
                value={form.name}
                onChange={(event) => field('name', event.target.value)}
              />
            </Field>
            <Field label="SKU">
              <Input
                required
                value={form.code}
                onChange={(event) => field('code', event.target.value)}
              />
            </Field>
            <Field label="Código de barras">
              <div className="flex gap-2">
                <Input
                  ref={barcodeInputRef}
                  value={form.barcode}
                  onChange={(event) => field('barcode', event.target.value)}
                  onKeyDown={barcodeEntry.onKeyDown}
                  placeholder="Escanear o generar"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Escanear con cámara"
                  onClick={() => setCameraOpen(true)}
                >
                  <Camera className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Generar código interno"
                  disabled={generating}
                  onClick={() => void generateBarcode()}
                >
                  <Wand2 className="size-4" aria-hidden />
                </Button>
              </div>
              {barcodeError ? (
                <p className="text-xs text-destructive">{barcodeError}</p>
              ) : null}
              <BarcodeCameraDialog
                open={cameraOpen}
                onOpenChange={setCameraOpen}
                onDetected={(value) => field('barcode', value)}
              />
            </Field>
            <ExtraBarcodesField
              mainBarcode={form.barcode}
              values={form.extraBarcodes}
              onChange={(values) => field('extraBarcodes', values)}
            />
            <Field label="Categoría">
              <select
                className={SELECT_CLASS}
                value={form.categoryId}
                onChange={(event) => changeCategory(event.target.value)}
              >
                <option value="">Sin categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tipo">
              <select
                className={SELECT_CLASS}
                value={form.productType}
                onChange={(event) =>
                  field(
                    'productType',
                    event.target.value as ProductForm['productType'],
                  )
                }
              >
                <option value="PRODUCT">Producto</option>
                <option value="SERVICE">Servicio</option>
              </select>
            </Field>
            <Field label="Unidad">
              <select
                required
                className={SELECT_CLASS}
                value={form.unit}
                onChange={(event) => field('unit', event.target.value)}
              >
                {UNIT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                {UNIT_OPTIONS.some((option) => option.value === form.unit) ? null : (
                  <option value={form.unit}>{unitLabel(form.unit)}</option>
                )}
              </select>
            </Field>
            {showCosts ? (
              <Field label="Costo">
                <Input
                  required
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.cost}
                  onChange={(event) => field('cost', event.target.value)}
                />
              </Field>
            ) : null}
            <Field label="Precio de venta">
              <Input
                required
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={form.salePrice}
                onChange={(event) => field('salePrice', event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Debe ser mayor que cero para evitar ventas sin importe.
              </p>
            </Field>
            <Field label="Impuesto %">
              <Input
                required
                type="number"
                inputMode="decimal"
                min="0"
                max="100"
                step="0.01"
                value={form.taxRate}
                onChange={(event) => field('taxRate', event.target.value)}
              />
            </Field>
            <Field label="Descripción">
              <Input
                value={form.description}
                onChange={(event) => field('description', event.target.value)}
              />
            </Field>
            {showVariants ? (
              <div
                className="space-y-1.5 text-sm font-medium sm:col-span-2"
                data-tour="product-variant-editor"
              >
                <span>{caseCategory
                    ? 'Modelos y stock'
                    : sizedCategory
                      ? 'Variantes'
                      : 'Colores o tipos'}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {caseCategory
                    ? 'Una fila por modelo o color de funda, con las unidades que entran de cada una.'
                    : selectedCategory && sizedCategory
                      ? `Talles, ml o litros según la categoría "${selectedCategory.name}". El comprador va a ver cuál está disponible.`
                      : 'Si el producto viene en varios colores o tipos, agregá una fila por cada uno con su stock (ej. Negro 1, Rojo 17).'}
                </span>
                <div className="space-y-2">
                  {variantDraft.map((row, index) => (
                    <div
                      key={index}
                      className={
                        stockPerVariant
                          ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_5rem_auto] items-center gap-2'
                          : 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2'
                      }
                    >
                      <Input
                        placeholder={
                          caseCategory
                            ? 'Modelo / color (ej. iPhone 15 negra)'
                            : sizedCategory
                              ? 'Etiqueta (ej. M, 500ml)'
                              : 'Color o tipo (ej. Rojo)'
                        }
                        aria-label="Nombre de la variante"
                        required={Boolean(row.id) || Number(row.stock) > 0}
                        maxLength={50}
                        value={row.label}
                        onChange={(event) =>
                          setVariantDraft((current) =>
                            current.map((value, valueIndex) =>
                              valueIndex === index
                                ? { ...value, label: event.target.value }
                                : value,
                            ),
                          )
                        }
                      />
                      <Input
                        placeholder="Sufijo SKU (opcional)"
                        maxLength={30}
                        value={row.skuSuffix}
                        onChange={(event) =>
                          setVariantDraft((current) =>
                            current.map((value, valueIndex) =>
                              valueIndex === index
                                ? { ...value, skuSuffix: event.target.value }
                                : value,
                            ),
                          )
                        }
                      />
                      {stockPerVariant ? (
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          placeholder="Stock"
                          aria-label={`Stock de ${row.label || 'la variante'}`}
                          value={row.stock}
                          onChange={(event) =>
                            setVariantDraft((current) =>
                              current.map((value, valueIndex) =>
                                valueIndex === index
                                  ? { ...value, stock: event.target.value }
                                  : value,
                              ),
                            )
                          }
                        />
                      ) : null}
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Quitar variante"
                        onClick={() =>
                          setVariantDraft((current) =>
                            current.filter((_, valueIndex) => valueIndex !== index),
                          )
                        }
                      >
                        <X className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setVariantDraft((current) => [
                      ...current,
                      { label: '', skuSuffix: '', stock: '' },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden />
                  {caseCategory
                    ? 'Agregar modelo'
                    : sizedCategory
                      ? 'Agregar variante'
                      : 'Agregar color o tipo'}
                </Button>
                {stockPerVariant && variantDraft.length > 0 ? (
                  <p className="text-xs font-normal text-muted-foreground">
                    Stock total: {formatQuantity(variantStockTotal, form.unit)}
                    {unsplitStock > 0
                      ? `. Había ${formatQuantity(unsplitStock, form.unit)} sin separar: al guardar, el stock pasa a ser la suma de las filas.`
                      : ''}
                    {editing
                      ? ' Si quitás una fila, sus unidades salen del stock.'
                      : ''}
                  </p>
                ) : null}
              </div>
            ) : null}
            {stockEnabled && !stockPerVariant ? (
              <Field label={editing ? 'Stock' : 'Stock inicial'}>
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={form.stockQuantity}
                  onChange={(event) => field('stockQuantity', event.target.value)}
                />
                {editing && variantDraft.length > 0 ? (
                  <span className="flex flex-wrap items-center gap-2 text-xs font-normal text-muted-foreground">
                    Este producto lleva el stock sin separar por variante.
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onSplitStock}
                    >
                      Separar stock
                    </Button>
                  </span>
                ) : null}
              </Field>
            ) : null}
            {stockEnabled && warehouses.length > 1 ? (
              <Field label="Depósito del stock">
                <select
                  className={SELECT_CLASS}
                  value={form.warehouseId}
                  onChange={(event) => onWarehouseChange(event.target.value)}
                >
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 sm:size-4"
                checked={form.tracksStock}
                disabled={form.productType === 'SERVICE'}
                onChange={(event) =>
                  field('tracksStock', event.target.checked)
                }
              />
              Controla stock
            </label>
            {editing ? (
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5 sm:size-4"
                  checked={form.isActive}
                  onChange={(event) =>
                    field('isActive', event.target.checked)
                  }
                />
                Producto activo
              </label>
            ) : null}
          </div>
          <DialogFooter className="m-0 flex-row rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-3xl">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 sm:h-9 sm:flex-none"
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="h-11 flex-1 sm:h-9 sm:flex-none"
              disabled={saving}
            >
              {saving ? 'Guardando' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Other barcodes of the same product, e.g. one per supplier or batch. */
function ExtraBarcodesField({
  mainBarcode,
  values,
  onChange,
}: {
  mainBarcode: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  function add(raw: string) {
    const value = raw.trim().replace(/\s+/g, ' ');
    setDraft('');
    if (!value) return;
    if (value === mainBarcode.trim() || values.includes(value)) {
      setMessage(`El código ${value} ya está cargado en este producto.`);
      return;
    }
    setMessage(null);
    onChange([...values, value]);
  }

  return (
    <div className="space-y-1.5 text-sm sm:col-span-2">
      <span className="block font-medium">Otros códigos de barra</span>
      <p className="text-xs text-muted-foreground">
        Si el mismo producto llega con códigos distintos, agregalos acá:
        escanear cualquiera de ellos encuentra este producto.
      </p>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // The scanner ends with Enter: add the code instead of saving the form.
            if (event.key === 'Enter') {
              event.preventDefault();
              add(draft);
            }
          }}
          placeholder="Escanear o escribir y Enter"
          aria-label="Agregar otro código de barras"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Escanear otro código con cámara"
          onClick={() => setCameraOpen(true)}
        >
          <Camera className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Agregar código"
          disabled={!draft.trim()}
          onClick={() => add(draft)}
        >
          <Plus className="size-4" aria-hidden />
        </Button>
      </div>
      {message ? <p className="text-xs text-destructive">{message}</p> : null}
      {values.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pl-2.5 pr-1 font-mono text-xs"
            >
              {value}
              <button
                type="button"
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={`Quitar código ${value}`}
                onClick={() => onChange(values.filter((item) => item !== value))}
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <BarcodeCameraDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onDetected={(value) => add(value)}
      />
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/** Units per variant, added up across warehouses. */
function VariantStockDetail({ product }: { product: Product }) {
  const [rows, setRows] = useState<StockRow[] | null>(null);

  useEffect(() => {
    let active = true;
    stockService
      .list({ productId: product.id })
      .then((result) => active && setRows(result))
      // Without stock access the breakdown stays hidden.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [product.id]);

  if (!rows?.some((row) => row.variant_id)) return null;
  const quantityOf = (variantId: string | null) =>
    rows
      .filter((row) => row.variant_id === variantId)
      .reduce((sum, row) => sum + Number(row.quantity), 0);
  const unassigned = quantityOf(null);

  return (
    <div className="col-span-2">
      <dt className="text-muted-foreground">Stock por tipo</dt>
      <dd className="mt-1 flex flex-wrap gap-1.5">
        {product.product_variant.map((variant) => (
          <span
            key={variant.id}
            className="rounded-full border bg-muted/40 px-2.5 py-0.5 text-xs"
          >
            {variant.label}:{' '}
            <strong>{formatQuantity(quantityOf(variant.id), product.unit)}</strong>
          </span>
        ))}
        {unassigned > 0 ? (
          <span className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground">
            Sin separar: {formatQuantity(unassigned, product.unit)}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * Takes the units of the variants being removed out of stock, in every
 * warehouse. It runs before the removal because the API only adjusts active
 * variants, and a deactivated one would keep counting in the total.
 */
async function clearRemovedVariantStock(
  productId: string,
  stockRows: StockRow[],
  original: Product['product_variant'],
  draft: VariantDraftRow[],
) {
  const keptIds = new Set(draft.map((row) => row.id));
  const removedIds = new Set(
    original.map((variant) => variant.id).filter((id) => !keptIds.has(id)),
  );
  for (const row of stockRows) {
    if (!row.variant_id || !removedIds.has(row.variant_id)) continue;
    const quantity = Number(row.quantity);
    if (!(quantity > 0)) continue;
    await stockService.adjust({
      productId,
      variantId: row.variant_id,
      warehouseId: row.warehouse_id,
      movementType: 'ADJUSTMENT_OUT',
      quantity,
      reason: 'Variante quitada desde la ficha del producto',
    });
  }
}

async function saveVariants(
  productId: string,
  original: Product['product_variant'],
  draft: VariantDraftRow[],
) {
  const originalById = new Map(original.map((variant) => [variant.id, variant]));
  const draftIds = new Set(
    draft.map((row) => row.id).filter((id): id is string => Boolean(id)),
  );

  const removed = original.filter((variant) => !draftIds.has(variant.id));
  const toCreate = draft.filter(
    (row) => !row.id && row.label.trim().length > 0,
  );
  const toUpdate = draft.filter((row) => {
    if (!row.id) return false;
    const previous = originalById.get(row.id);
    if (!previous) return false;
    return (
      row.label.trim() !== previous.label ||
      (row.skuSuffix.trim() || null) !== previous.sku_suffix
    );
  });

  const [created] = await Promise.all([
    Promise.all(
      toCreate.map(async (row) => {
        const variant = await productsService.createVariant(productId, {
          label: row.label.trim(),
          skuSuffix: row.skuSuffix.trim() || undefined,
        });
        return { row, id: variant.id };
      }),
    ),
    ...toUpdate.map((row) =>
      productsService.updateVariant(productId, row.id!, {
        label: row.label.trim(),
        skuSuffix: row.skuSuffix.trim() || undefined,
      }),
    ),
    ...removed.map((variant) =>
      productsService.removeVariant(productId, variant.id),
    ),
  ]);
  return created;
}

/**
 * Turns the quantities typed in the product dialog into stock movements:
 * only the difference against the balance seen when the dialog opened is
 * recorded, so sales made in between are not overwritten.
 */
async function syncStock({
  productId,
  warehouseId,
  isNew,
  baseline,
  perVariant,
  productQuantity,
  variantRows,
  createdVariants,
}: {
  productId: string;
  warehouseId: string;
  isNew: boolean;
  baseline: StockBaseline;
  perVariant: boolean;
  productQuantity: string;
  variantRows: VariantDraftRow[];
  createdVariants: Array<{ row: VariantDraftRow; id: string }>;
}) {
  const createdIds = new Map(createdVariants.map(({ row, id }) => [row, id]));
  const targets: Array<{ variantId?: string; desired: string }> = perVariant
    ? variantRows
        .filter((row) => row.label.trim())
        .map((row) => ({
          variantId: row.id ?? createdIds.get(row),
          desired: row.stock,
        }))
        .filter((target) => Boolean(target.variantId))
    : [{ desired: productQuantity }];
  // Splitting: once quantities are given per variant they replace the
  // product-level balance. It goes last so a failure never loses units.
  if (
    perVariant &&
    (baseline[''] ?? 0) > 0 &&
    targets.some((target) => target.desired.trim() !== '')
  ) {
    targets.push({ desired: '0' });
  }

  // Sequential: each movement locks the same product stock rows.
  for (const target of targets) {
    if (target.desired.trim() === '') continue;
    const delta =
      Number(target.desired) - (baseline[target.variantId ?? ''] ?? 0);
    if (!Number.isFinite(delta) || delta === 0) continue;
    await stockService.adjust({
      productId,
      variantId: target.variantId,
      warehouseId,
      movementType:
        delta < 0 ? 'ADJUSTMENT_OUT' : isNew ? 'INITIAL' : 'ADJUSTMENT_IN',
      quantity: Math.abs(delta),
      reason: isNew
        ? 'Stock inicial al cargar el producto'
        : 'Ajuste desde la ficha del producto',
    });
  }
}

function errorMessage(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : 'No se pudo completar la operación.';
}
