"use client";
import LineDetails from "@/app/components/Cart/LineDetails";
import { getProductInfo, imageAltOf } from "@/utils/product";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  useDraftCustomItems,
  useFormatDraftAmount,
} from "@/hooks/useDraftCustomItems";
import { useFormatLine } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import {
  cn,
  getMinQty,
  replaceNullWithPlaceholder,
  resolveCartQty,
} from "@/lib/utils";
import {
  clearAllCart,
  deleteCart,
  fetchCartList,
  updateCart,
  updateCustomItem,
} from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { showCartError } from "@/utils/cartError";
import { errorMessage } from "@/utils/message";
import { Image as ImageIcon, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import ProductPrice from "../productprice/ProductPrice";
import CartListSkeleton from "./CartListSkeleton";
import CartLoadingOverlay from "./CartLoadingOverlay";
import StockPositionLines from "./StockPositionLines";

import {
  removeShippingRate,
  resetShippingRates,
} from "@/redux/slices/shippingSlice";

// A draft's custom product has no cart row: it goes by its order line
const getQtyKey = (item: any): string =>
  item.isCustom ? `custom-${item.orderItemId}` : item.cartItemId;

const CartList = () => {
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state: RootState) => state.carts.items);

  const draftCustomItems = useDraftCustomItems();
  const formatDraftAmount = useFormatDraftAmount();

  const formatLine = useFormatLine();
  const [quantities, setQuantities] = useState<{
    [key: string]: number | string;
  }>({});
  const { loading, cartLoading, loaded } = useAppSelector(
    (state: RootState) => state.carts,
  );
  const [updatingQty, setUpdatingQty] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<any | null>(null);
  const handleChange = (id: string, value: string) => {
    if (value === "" || /^\d*$/.test(value)) {
      setQuantities((prev) => ({
        ...prev,
        [id]: value,
      }));
    }
  };
  function removeLocalShipping() {
    dispatch(removeShippingRate());
    dispatch(resetShippingRates());
  }

  const confirmDelete = () => {
    if (itemToDelete) {
      setUpdatingQty(itemToDelete.cartItemId);
      setIsDialogOpen(false);

      dispatch(deleteCart({ id: itemToDelete?.cartItemId }))
        .unwrap()
        .then(() => {
          removeLocalShipping();
          return dispatch(fetchCartList());
        })
        .finally(() => {
          setItemToDelete(null);
          setUpdatingQty(null);
        });
    }
  };
  useEffect(() => {
    const updatedQuantities: { [key: string]: number } = {};
    cart.forEach((item) => {
      updatedQuantities[item.cartItemId] = item.quantity;
    });
    setQuantities(updatedQuantities);
  }, [cart]);

  const handleQtyCommit = (item: any) => {
    const id = getQtyKey(item);
    // Nothing typed yet: the quantity it has
    const entered = quantities[id] ?? item.quantity;
    const { quantity: newQty, error } = resolveCartQty(entered, item);
    if (error) errorMessage(error);

    if (newQty === Number(item.quantity)) {
      setQuantities((prev) => ({ ...prev, [id]: item.quantity }));
      return;
    }

    setQuantities((prev) => ({ ...prev, [id]: newQty }));
    setUpdatingQty(id);
    const update = item.isCustom
      ? dispatch(
          updateCustomItem({ orderItemId: item.orderItemId, quantity: newQty }),
        ).unwrap()
      : dispatch(
          updateCart({
            id,
            data: {
              quantity: newQty,
            },
          }),
        ).unwrap();
    update
      .then(() => {
        removeLocalShipping();
        return dispatch(fetchCartList());
      })
      .catch((err) => {
        showCartError(err, "Failed to update cart");
        setQuantities((prev) => ({ ...prev, [id]: item.quantity }));
      })
      .finally(() => {
        setUpdatingQty(null);
      });
  };

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  const hasCartItems = cart?.length > 0;
  const isInitialLoading = !loaded || loading || cartLoading;
  // A draft with only custom products isn't empty
  const isEmpty =
    !hasCartItems && !draftCustomItems.length && !isInitialLoading;

  // Shared qty <input> so mobile + desktop stay identical in behaviour.
  const qtyInput = (item: any) => (
    <div className="w-[50px] h-[44px] border border-line overflow-hidden bg-white shrink-0">
      <input
        aria-label={`Quantity of ${item.name || "item"}`}
        type="number"
        min={getMinQty(item)}
        value={
          quantities[getQtyKey(item)] === undefined
            ? item.quantity
            : quantities[getQtyKey(item)]
        }
        onChange={(e) => handleChange(getQtyKey(item), e.target.value)}
        onKeyDown={handleQtyKeyDown}
        onBlur={() => handleQtyCommit(item)}
        className="w-[50px] h-[44px] text-center py-2 outline-none !text-[15px] !font-bold text-text-secondary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );

  // Under the unit price: the price before the sale and what is saved
  const salePrices = (item: any) => {
    const { isOnSale, wasPrice, price } = getProductInfo(item);
    if (!isOnSale) return null;
    return (
      <span className="block text-[12px] leading-[18px] text-text-subtle">
        <span className="block">
          Was{" "}
          <s>
            <ProductPrice price={wasPrice} inline className="text-[12px]!" />
          </s>
        </span>
        <span className="block text-danger-deep">
          You save{" "}
          <ProductPrice
            price={wasPrice - price}
            inline
            className="text-[12px]!"
          />
        </span>
      </span>
    );
  };

  const removeButton = (item: any) => (
    <button
      onClick={() => {
        setItemToDelete(item);
        setIsDialogOpen(true);
      }}
      className="relative tap-area shrink-0 w-[18px] h-[18px] rounded-full bg-confirmation hover:bg-confirmation-hover-light text-white flex items-center justify-center transition"
      aria-label="Remove item"
    >
      <X size={14} strokeWidth={3} />
    </button>
  );

  const imagePlaceholder = (className: string) => (
    <div
      aria-hidden="true"
      className={cn(
        "aspect-square flex items-center justify-center border border-line bg-store-bg text-icon-muted",
        className,
      )}
    >
      <ImageIcon className="w-2/5 h-2/5" strokeWidth={1} />
    </div>
  );

  return (
    <div
      className={
        isEmpty
          ? "w-full bg-card-bg border border-line-soft 2xl:w-full p-7 flex items-center min-h-[259px]"
          : "w-full bg-card-bg 2xl:w-full shadow-[0_0_1px_0_var(--overlay)] p-[21px]"
      }
    >
      {!isEmpty && (
        <div className="hidden min-[801px]:grid grid-cols-[1fr_12%_13%_20%_16%] pb-[14px] text-[14px] font-bold text-text-secondary">
          <span>Item</span>
          <span>SKU</span>
          <span className="text-right pr-[11px]">Price</span>
          <span className="text-center">Quantity</span>
          <span className="text-right">Total</span>
        </div>
      )}

      {isInitialLoading ? (
        <CartListSkeleton />
      ) : !isEmpty ? (
        <div className="relative">
          {cart.map((item, idx) => (
            <div key={item?.cartItemId}>
              <div
                className={
                  idx === cart.length - 1 ? "" : "border-b border-line"
                }
              >
                {/* Mobile Layout */}
                <div className="min-[801px]:hidden py-4">
                  <Image
                    width={167}
                    height={167}
                    src={item.image?.[0]?.path || "/default-product-image.svg"}
                    alt={imageAltOf(item.image?.[0], item.name)}
                    className="float-left size-[112px] min-[551px]:size-[167px] object-contain mr-5"
                  />

                  <p className="text-[14px] text-text-faint">
                    {replaceNullWithPlaceholder(item.brand?.name, "—")}
                  </p>

                  <Link href={`${item?.productUrl || "#"}`}>
                    <p className="text-[15px] leading-[18px] text-text-secondary break-words">
                      {replaceNullWithPlaceholder(item.name, "N/A")}
                    </p>
                  </Link>
                  <LineDetails item={item} />

                  <div className="clear-both pt-4">
                    <div className="flex items-center gap-3 py-1">
                      <span className="min-w-[90px] text-[14px] font-bold text-text-secondary">
                        SKU
                      </span>
                      <span className="text-[14px] text-text-secondary">
                        {replaceNullWithPlaceholder(item.sku, "N/A")}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 min-[551px]:grid-cols-3 min-[551px]:items-start gap-y-1">
                      <div className="flex items-center gap-3 py-1 min-[551px]:min-h-[48px]">
                        <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-text-secondary">
                          Price
                        </span>
                        <span className="text-[14px] text-text-secondary">
                          <ProductPrice price={item.price} inline={true} />
                          {salePrices(item)}
                        </span>
                      </div>

                      <div className="flex items-start gap-3 py-1">
                        <span className="shrink-0 min-w-[90px] min-[551px]:min-w-0 text-[14px] leading-[40px] font-bold text-text-secondary">
                          Quantity
                        </span>
                        <div className="min-w-0">
                          {qtyInput(item)}
                          <StockPositionLines
                            stockPosition={item.stockPosition}
                            quantity={item.quantity}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 py-1 min-[551px]:min-h-[48px]">
                        <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-text-secondary">
                          Total
                        </span>

                        <strong className="text-[14px] font-bold text-text-secondary">
                          {formatLine(item?.price, item?.quantity, item?.lineTotal)}
                        </strong>

                        {removeButton(item)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Layout */}
                <div className="hidden min-[801px]:grid grid-cols-[1fr_12%_13%_20%_16%] items-center pt-[11px] pb-[21px]">
                  <div className="flex items-center gap-[21px] pr-[21px] min-w-0">
                    <Image
                      width={84}
                      height={84}
                      src={
                        item.image?.[0]?.path || "/default-product-image.svg"
                      }
                      alt={imageAltOf(item.image?.[0], item.name)}
                      className="size-[84px] shrink-0 object-contain"
                    />

                    <div className="min-w-0">
                      <p className="text-[14px] leading-[21px] text-text-faint">
                        {replaceNullWithPlaceholder(item.brand?.name, "—")}
                      </p>

                      <Link href={`${item?.productUrl || "#"}`}>
                        <p className="text-[15px] leading-[18px] text-text-secondary break-words">
                          {replaceNullWithPlaceholder(item.name, "N/A")}
                        </p>
                      </Link>
                      <LineDetails item={item} />
                    </div>
                  </div>

                  <p className="text-[14px] text-text-secondary">
                    {replaceNullWithPlaceholder(item.sku, "N/A")}
                  </p>

                  <p className="text-[14px] text-text-secondary text-right pr-[11px]">
                    <ProductPrice price={Number(item.price)} inline={true} />
                    {salePrices(item)}
                  </p>

                  <div className="flex min-w-0 flex-col items-center px-1">
                    {qtyInput(item)}
                    <StockPositionLines
                      stockPosition={item.stockPosition}
                      quantity={item.quantity}
                      className="max-w-full text-center"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-[14px]">
                    <strong className="text-[14px] font-bold text-text-secondary">
                      {formatLine(item.price, item.quantity, item.lineTotal)}
                    </strong>

                    {removeButton(item)}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {draftCustomItems.map((item, idx) => (
            <div
              key={`custom-${item.orderItemId}`}
              className={cn(
                (hasCartItems || idx > 0) && "border-t border-line",
              )}
            >
              {/* Mobile Layout */}
              <div className="min-[801px]:hidden py-4">
                {imagePlaceholder(
                  "float-left w-[112px] min-[551px]:w-[167px] mr-5",
                )}

                <p className="text-[15px] leading-[18px] text-text-secondary break-words">
                  {replaceNullWithPlaceholder(item.name, "N/A")}
                </p>

                <div className="clear-both pt-4">
                  <div className="flex items-center gap-3 py-1">
                    <span className="min-w-[90px] text-[14px] font-bold text-text-secondary">
                      SKU
                    </span>
                    <span className="text-[14px] text-text-secondary">
                      {replaceNullWithPlaceholder(item.sku, "N/A")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-y-1">
                    <div className="flex items-center gap-3 py-1">
                      <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-text-secondary">
                        Price
                      </span>
                      <span className="text-[14px] text-text-secondary">
                        {formatDraftAmount(item.price, 1, item.currencyCode)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 py-1">
                      <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-text-secondary">
                        Quantity
                      </span>
                      {qtyInput(item)}
                    </div>

                    <div className="flex items-center gap-3 py-1">
                      <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-text-secondary">
                        Total
                      </span>
                      <strong className="text-[14px] font-bold text-text-secondary">
                        {formatDraftAmount(
                          item.price,
                          item.quantity,
                          item.currencyCode,
                        )}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop Layout */}
              <div className="hidden min-[801px]:grid grid-cols-[1fr_12%_13%_20%_16%] items-center pt-[11px] pb-[21px]">
                <div className="flex items-center gap-[21px] pr-[21px] min-w-0">
                  {imagePlaceholder("size-[84px] shrink-0")}

                  <p className="text-[15px] leading-[18px] text-text-secondary break-words min-w-0">
                    {replaceNullWithPlaceholder(item.name, "N/A")}
                  </p>
                </div>

                <p className="text-[14px] text-text-secondary">
                  {replaceNullWithPlaceholder(item.sku, "N/A")}
                </p>

                <p className="text-[14px] text-text-secondary text-right pr-[11px]">
                  {formatDraftAmount(item.price, 1, item.currencyCode)}
                </p>

                <div className="flex justify-center">{qtyInput(item)}</div>

                <div className="flex items-center justify-end">
                  <strong className="text-[14px] font-bold text-text-secondary">
                    {formatDraftAmount(
                      item.price,
                      item.quantity,
                      item.currencyCode,
                    )}
                  </strong>
                </div>
              </div>
            </div>
          ))}

          {(loading || cartLoading || updatingQty) && <CartLoadingOverlay />}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center text-center w-full">
          <p className="font-normal text-[22px] text-text-secondary leading-none mb-[11px]">
            Your cart is empty
          </p>

          <Link href="/products">
            <button className="font-button h-[40px] px-4 md:px-12 rounded-md bg-confirmation-bright hover:bg-confirmation-hover-light transition text-text-on-brand text-[14px] font-light">
              Click here to continue shopping
            </button>
          </Link>
        </div>
      )}

      {/* Clears the cart's products; a draft's custom products can't be removed */}
      {(hasCartItems || isInitialLoading) && (
        <div className="flex justify-end items-center">
          <button
            onClick={() => dispatch(clearAllCart())}
            disabled={!hasCartItems}
            className="font-button relative tap-area w-full md:w-auto whitespace-nowrap py-[6px] px-[21px] text-[13px] font-light text-text-secondary border border-line rounded-[4px] hover:bg-surface-muted transition"
          >
            Empty Cart
          </button>
        </div>
      )}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[500px] p-[20px] rounded-[4px] border-0 gap-0 text-center"
        >
          <DialogTitle className="sr-only">Delete Item</DialogTitle>

          <div className="mx-auto mt-[20px] mb-[30px] flex h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-danger-soft">
            <span className="text-[60px] font-normal leading-none text-danger-soft">
              !
            </span>
          </div>

          <p className="text-center text-[16px] font-light text-text-secondary">
            Are you sure you want to delete this item?
          </p>

          <div className="mt-[25px] mb-[12px] flex items-center justify-center">
            <button
              type="button"
              onClick={confirmDelete}
              className="font-button rounded-[4px] border-[0.667px] border-line bg-transparent py-[8px] px-[32px] text-[14px] text-text-secondary outline-none transition-colors hover:border-confirmation focus:border-confirmation focus:ring-1 focus:ring-confirmation"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => setIsDialogOpen(false)}
              className="font-button ml-[11px] rounded-[4px] border-[0.667px] border-confirmation bg-confirmation py-[8px] px-[32px] text-[14px] text-text-on-brand transition-colors hover:bg-confirmation-hover-light"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CartList;
