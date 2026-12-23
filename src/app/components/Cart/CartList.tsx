"use client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useFormatLine } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import {
  clampQty,
  getMinQty,
  getQtyError,
  replaceNullWithPlaceholder,
} from "@/lib/utils";
import {
  clearAllCart,
  deleteCart,
  fetchCartList,
  updateCart,
} from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import ProductPrice from "../productprice/ProductPrice";
import CartListSkeleton from "./CartListSkeleton";
import CartLoadingOverlay from "./CartLoadingOverlay";

import {
  removeShippingRate,
  resetShippingRates,
} from "@/redux/slices/shippingSlice";
const CartList = () => {
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state: RootState) => state.carts.items);
  // Line totals rounded the same way as the order summary (unit price × qty)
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
    const id = item.cartItemId;
    const qtyError = getQtyError(quantities[id], item);
    if (qtyError) errorMessage(qtyError);
    const newQty = clampQty(quantities[id], item);

    if (newQty === Number(item.quantity)) {
      setQuantities((prev) => ({ ...prev, [id]: item.quantity }));
      return;
    }

    setQuantities((prev) => ({ ...prev, [id]: newQty }));
    setUpdatingQty(id);
    dispatch(
      updateCart({
        id,
        data: {
          quantity: newQty,
        },
      }),
    )
      .unwrap()
      .then(() => {
        removeLocalShipping();
        return dispatch(fetchCartList());
      })
      .catch(() => {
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

  const isInitialLoading = !loaded || loading || cartLoading;
  const isEmpty = !cart?.length && !isInitialLoading;

  // Shared qty <input> so mobile + desktop stay identical in behaviour.
  const qtyInput = (item: any) => (
    <div className="w-[50px] h-[40px] border border-[#ebebeb] overflow-hidden bg-white shrink-0">
      <input
        type="number"
        min={getMinQty(item)}
        value={
          quantities[item.cartItemId] === undefined
            ? item.quantity
            : quantities[item.cartItemId]
        }
        onChange={(e) => handleChange(item.cartItemId, e.target.value)}
        onKeyDown={handleQtyKeyDown}
        onBlur={() => handleQtyCommit(item)}
        className="w-[50px] h-[40px] text-center py-2 outline-none !text-[15px] !font-bold text-[#333333] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );

  const removeButton = (item: any) => (
    <button
      onClick={() => {
        setItemToDelete(item);
        setIsDialogOpen(true);
      }}
      className="shrink-0 w-[18px] h-[18px] rounded-full bg-[#FF482E] hover:bg-[#F15939] text-white flex items-center justify-center transition"
      aria-label="Remove item"
    >
      <X size={14} strokeWidth={3} />
    </button>
  );

  return (
    <div
      className={
        isEmpty
          ? "w-full border border-[#D6D6D6] 2xl:w-full p-7 flex items-center min-h-[259px]"
          : "w-full 2xl:w-full shadow-[0_0_1px_0_rgba(0,0,0,0.5)] p-[21px]"
      }
    >
      {!isEmpty && (
        <div className="hidden min-[801px]:grid grid-cols-[1fr_12%_15%_15%_15%] pb-[14px] text-[14px] font-bold text-[#333333]">
          <span>Item</span>
          <span>SKU</span>
          <span className="text-right pr-[11px]">Price</span>
          <span className="text-center">Quantity</span>
          <span className="text-right">Total</span>
        </div>
      )}

      {isInitialLoading ? (
        <CartListSkeleton />
      ) : cart?.length > 0 ? (
        <div className="relative">
          {cart.map((item, idx) => (
            <div key={item?.id}>
              <div
                className={
                  idx === cart.length - 1 ? "" : "border-b border-[#ebebeb]"
                }
              >
                {/* Mobile Layout */}
                <div className="min-[801px]:hidden py-4">
                  <Image
                    width={167}
                    height={167}
                    src={item.image?.[0]?.path || "/default-product-image.svg"}
                    alt={item.name}
                    className="float-left size-[112px] min-[551px]:size-[167px] object-contain mr-5"
                  />

                  <p className="text-[14px] text-[#959595]">
                    {replaceNullWithPlaceholder(item.brand?.name, "—")}
                  </p>

                  <Link href={`${item?.productUrl || "#"}`}>
                    <p className="text-[15px] leading-[18px] text-[#333333] break-words">
                      {replaceNullWithPlaceholder(item.name, "N/A")}
                    </p>
                  </Link>

                  <div className="clear-both pt-4">
                    <div className="flex items-center gap-3 py-1">
                      <span className="min-w-[90px] text-[14px] font-bold text-[#333333]">
                        SKU
                      </span>
                      <span className="text-[14px] text-[#333333]">
                        {replaceNullWithPlaceholder(item.sku, "N/A")}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 min-[551px]:grid-cols-3 gap-y-1">
                      <div className="flex items-center gap-3 py-1">
                        <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-[#333333]">
                          Price
                        </span>
                        <span className="text-[14px] text-[#333333]">
                          <ProductPrice price={item.price} inline={true} />
                        </span>
                      </div>

                      <div className="flex items-center gap-3 py-1">
                        <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-[#333333]">
                          Quantity
                        </span>
                        {qtyInput(item)}
                      </div>

                      <div className="flex items-center gap-3 py-1">
                        <span className="min-w-[90px] min-[551px]:min-w-0 text-[14px] font-bold text-[#333333]">
                          Total
                        </span>

                        <strong className="text-[14px] font-bold text-[#333333]">
                          {formatLine(item?.price, item?.quantity)}
                        </strong>

                        {removeButton(item)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Layout */}
                <div className="hidden min-[801px]:grid grid-cols-[1fr_12%_15%_15%_15%] items-center pt-[11px] pb-[21px]">
                  <div className="flex items-center gap-[21px] pr-[21px] min-w-0">
                    <Image
                      width={84}
                      height={84}
                      src={
                        item.image?.[0]?.path || "/default-product-image.svg"
                      }
                      alt={item.name}
                      className="size-[84px] shrink-0 object-contain"
                    />

                    <div className="min-w-0">
                      <p className="text-[14px] leading-[21px] text-[#959595]">
                        {replaceNullWithPlaceholder(item.brand?.name, "—")}
                      </p>

                      <Link href={`${item?.productUrl || "#"}`}>
                        <p className="text-[15px] leading-[18px] text-[#333333] break-words">
                          {replaceNullWithPlaceholder(item.name, "N/A")}
                        </p>
                      </Link>
                    </div>
                  </div>

                  <p className="text-[14px] text-[#333333]">
                    {replaceNullWithPlaceholder(item.sku, "N/A")}
                  </p>

                  <p className="text-[14px] text-[#333333] text-right pr-[11px]">
                    <ProductPrice price={Number(item.price)} inline={true} />
                  </p>

                  <div className="flex justify-center">{qtyInput(item)}</div>

                  <div className="flex items-center justify-end gap-[14px]">
                    <strong className="text-[14px] font-bold text-[#333333]">
                      {formatLine(item.price, item.quantity)}
                    </strong>

                    {removeButton(item)}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {(loading || cartLoading || updatingQty) && <CartLoadingOverlay />}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center text-center w-full">
          <p className="font-normal text-[22px] text-[#333333] leading-none mb-[11px]">
            Your cart is empty
          </p>

          <Link href="/products">
            <button className="h-[40px] px-4 md:px-12 rounded-md bg-[#FF4F2F] hover:bg-[#F15939] transition text-white text-[14px] font-light">
              Click here to continue shopping
            </button>
          </Link>
        </div>
      )}

      {!isEmpty && (
        <div className="flex justify-end items-center">
          <button
            onClick={() => dispatch(clearAllCart())}
            disabled={!cart?.length}
            className="w-full md:w-[117px] py-[6px] px-[21px] text-[13px] font-light text-text-secondary border border-line rounded-[4px] hover:bg-surface-muted transition"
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

          <div className="mx-auto mt-[20px] mb-[30px] flex h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-[#cc4749]">
            <span className="text-[60px] font-normal leading-none text-[#cc4749]">
              !
            </span>
          </div>

          <p className="text-center text-[16px] font-light text-[#333333]">
            Are you sure you want to delete this item?
          </p>

          <div className="mt-[25px] mb-[12px] flex items-center justify-center">
            <button
              type="button"
              onClick={confirmDelete}
              className="rounded-[4px] border-[0.667px] border-[#ebebeb] bg-transparent py-[8px] px-[32px] text-[14px] text-[#333333] outline-none transition-colors hover:border-[#ff482e] focus:border-[#ff482e] focus:ring-1 focus:ring-[#ff482e]"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => setIsDialogOpen(false)}
              className="ml-[11px] rounded-[4px] border-[0.667px] border-[#ff482e] bg-[#ff482e] py-[8px] px-[32px] text-[14px] text-white transition-colors hover:bg-[#e63e26]"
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
