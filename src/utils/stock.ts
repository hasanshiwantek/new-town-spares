import { StockLevelDisplay } from "@/const/appConstants";

// web/inventory/settings (dashboard: inventory and backorder settings)
export type InventorySettings = {
  stockLevelDisplay: StockLevelDisplay | string | null;
  outOfStockMessage: string | null;
  showOosOnListing: boolean;
  showPreOrderInventory: boolean;
  showQuantityOnHand: boolean;
  showQuantityOnBackorder: boolean;
  showBackorderMessage: boolean;
  showBackorderAvailabilityPrompt: boolean;
  backorderAvailabilityPrompt: string | null;
  showShippingExpectation: boolean;
  shippingExpectationMessage: string | null;
};

// A product's stock, as the product APIs send it. Partial responses leave the
// fields out: undefined means "not sent", null means "no limit".
export type ProductStock = {
  trackInventory?: boolean | null;
  currentStock?: number | string | null;
  lowStock?: number | string | null;
  isPreOrder?: boolean | null;
  canBackorder?: boolean | null;
  // The most a shopper can buy; null = no limit
  availableToSell?: number | string | null;
  availableOnHand?: number | string | null;
  // null = unlimited
  availableForBackorder?: number | string | null;
  unlimitedBackorder?: boolean | null;
  backorderMessage?: string | null;
  availabilityText?: string | null;
};

// How a cart line is filled (cart/list, order-calculate)
export type StockPosition = {
  quantityOnHand: number;
  quantityBackordered: number;
  quantityOutOfStock: number;
  backorderMessage: string | null;
};

const IN_STOCK_TEXT = "In Stock";

const textOf = (value?: string | null) => value?.trim() || null;

// Doesn't depend on the settings: they only decide what is shown
export const isSellable = (product?: ProductStock | null): boolean => {
  const available = product?.availableToSell;
  // Older cached or partial data
  if (available === undefined) return Number(product?.currentStock) !== 0;
  return available === null || Number(available) > 0;
};

// Nothing on hand: every unit bought now is backordered
const isBackorderOnly = (product?: ProductStock | null) =>
  !!product?.canBackorder && !(Number(product.availableOnHand) > 0);

// "In Stock" would be wrong for a product with nothing on hand
const availabilityOf = (product?: ProductStock | null) =>
  textOf(product?.availabilityText) ??
  (isBackorderOnly(product) ? null : IN_STOCK_TEXT);

// Product page: the availability line, the stock level ("10 in stock", which
// replaces the plain "In Stock") and the prompt next to it
export const productPageStock = (
  product?: ProductStock | null,
  settings?: InventorySettings | null,
): { status: string | null; level: number | null; prompt: string | null } => {
  if (!isSellable(product))
    return {
      status: textOf(settings?.outOfStockMessage),
      level: null,
      prompt: null,
    };

  const status = availabilityOf(product);
  const hidden = { status, level: null, prompt: null };
  const display = settings?.stockLevelDisplay;
  if (
    !settings ||
    (display !== StockLevelDisplay.SHOW &&
      display !== StockLevelDisplay.SHOW_WHEN_LOW)
  )
    return hidden;

  const showsBackorderInfo =
    settings.showBackorderAvailabilityPrompt ||
    settings.showBackorderMessage ||
    settings.showQuantityOnBackorder;
  const stock = showsBackorderInfo
    ? product?.availableOnHand
    : product?.availableToSell;
  const quantity = stock == null ? null : Number(stock);

  // Not low: neither the number nor the prompt, like BigCommerce
  if (display === StockLevelDisplay.SHOW_WHEN_LOW) {
    const lowStock = Number(product?.lowStock) || 0;
    if (lowStock <= 0 || quantity === null || quantity > lowStock)
      return hidden;
  }

  const showsNumber =
    !!product?.trackInventory &&
    (!product.isPreOrder || settings.showPreOrderInventory);
  const canBeBackordered =
    !!product?.unlimitedBackorder || Number(product?.availableForBackorder) > 0;

  const level = showsNumber ? quantity : null;

  return {
    status: level !== null && status === IN_STOCK_TEXT ? null : status,
    level,
    prompt:
      settings.showBackorderAvailabilityPrompt && canBeBackordered
        ? textOf(settings.backorderAvailabilityPrompt)
        : null,
  };
};

// How many of `quantity` units would be backordered
export const backorderedQuantity = (
  product: ProductStock | null | undefined,
  quantity: unknown,
): number => {
  if (!product?.canBackorder) return 0;
  const over =
    (Number(quantity) || 0) - (Number(product.availableOnHand) || 0);
  const limit =
    product.unlimitedBackorder || product.availableForBackorder == null
      ? Infinity
      : Number(product.availableForBackorder) || 0;
  return Math.max(0, Math.min(over, limit));
};

// Multi-address: how many of an address's units are backordered. What is on
// hand goes to the addresses in order (`before` = units sent to earlier ones).
export const destinationBackordered = (
  position: StockPosition | null | undefined,
  quantity: number,
  before: number,
): number => {
  const onHandLeft = Math.max(
    0,
    (Number(position?.quantityOnHand) || 0) - before,
  );
  return Math.min(
    Math.max(0, quantity - onHandLeft),
    Number(position?.quantityBackordered) || 0,
  );
};

// Product cards and lists: the lines under the price
export const listingStockLines = (
  product?: ProductStock | null,
  settings?: InventorySettings | null,
): string[] => {
  const lines = !isSellable(product)
    ? [settings?.showOosOnListing ? textOf(settings.outOfStockMessage) : null]
    : [
        availabilityOf(product),
        isBackorderOnly(product) && settings?.showBackorderMessage
          ? textOf(product?.backorderMessage)
          : null,
      ];
  return lines.filter((line): line is string => !!line);
};
