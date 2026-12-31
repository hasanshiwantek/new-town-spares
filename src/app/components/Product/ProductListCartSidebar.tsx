"use client";

import LineDetails from "@/app/components/Cart/LineDetails";
import { useAddProductBySku } from "@/hooks/useAddProductBySku";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useAllowPurchasing } from "@/hooks/useAllowPurchasing";
import { resolveCartQty } from "@/lib/utils";
import { RootState } from "@/redux/store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addBySku,
  deleteCart,
  fetchCartList,
  updateCart,
} from "@/redux/slices/cartsSlice";
import { showCartError } from "@/utils/cartError";
import { errorMessage, successMessage } from "@/utils/message";
import { getProductInfo } from "@/utils/product";
import { removeFromStorage } from "@/utils/storage";
import { X } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import CartLoadingOverlay from "../Cart/CartLoadingOverlay";
import StockPositionLines from "../Cart/StockPositionLines";
import ProductPrice from "../productprice/ProductPrice";
import TotalSpinner from "@/app/components/Cart/TotalSpinner";
import { useCartQuote } from "@/hooks/useCartQuote";
import { useOrderTotals } from "@/hooks/useFormatPrice";
import { formatExact } from "@/lib/money";

export default function ProductListCartSidebar() {
  const cart = useAppSelector((state: RootState) => state.carts.items);
  const [updatingQty, setUpdatingQty] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<{
    [key: string]: number | string;
  }>({});

  const { loading, cartLoading } = useAppSelector(
    (state: RootState) => state.carts,
  );
  const router = useRouter();
  const { allowed: canPurchase } = useAllowPurchasing();
  const dispatch = useAppDispatch();
  const { skuInput, setSkuInput, qty, setQty, adding, handleAddBySku } =
    useAddProductBySku();
  function removeLocalShipping() {
    removeFromStorage("shippingCost");
    removeFromStorage("shippingData");
  }
  const handleChange = (id: string, value: string) => {
    if (value === "" || /^\d*$/.test(value)) {
      setQuantities((prev) => ({
        ...prev,
        [id]: value,
      }));
    }
  };

  const confirmDelete = (item: any) => {
    setUpdatingQty(item.cartItemId);

    // Keep the overlay up until the refreshed cart list lands.
    dispatch(deleteCart({ id: item.cartItemId }))
      .unwrap()
      .then(() => {
        removeLocalShipping();
        return dispatch(fetchCartList());
      })
      .catch(() => {})
      .finally(() => {
        setUpdatingQty(null);
      });
  };
  useEffect(() => {
    const updated: { [key: string]: number } = {};
    cart.forEach((item: any) => {
      updated[item.cartItemId] = item.quantity;
    });
    setQuantities(updated);
  }, [cart]);

  // Commits the edited qty on blur (Enter just blurs the input).
  const handleQtyCommit = (item: any) => {
    const id = item.cartItemId;
    const { quantity: newQty, error } = resolveCartQty(
      quantities[id] ?? item.quantity,
      item,
    );
    if (error) errorMessage(error);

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
        // Keep the overlay up until the refreshed prices land.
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

  const qtyInput = (item: any) => (
    <div className="w-[44px] h-[44px] border border-line overflow-hidden bg-white shrink-0">
      <input
        aria-label={`Quantity of ${item.name || "item"}`}
        type="number"
        min={getProductInfo(item).minQty}
        value={
          quantities[item.cartItemId] === undefined
            ? item.quantity
            : quantities[item.cartItemId]
        }
        onChange={(e) => handleChange(item.cartItemId, e.target.value)}
        onKeyDown={handleQtyKeyDown}
        onBlur={() => handleQtyCommit(item)}
        className="w-full h-full text-center py-2 outline-none !text-[10px] !font-bold text-text-secondary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  // The cart priced by the backend (saved shipping and coupon included), the
  // same totals as the cart page; until it arrives, the frontend's subtotal
  const { display: localTotals } = useOrderTotals({ cart, shippingRates: [] });
  const { totals: quoteTotals, loading: quoteLoading } = useCartQuote();
  const cartTotals = quoteTotals ?? localTotals;
  const subtotalText = cartTotals ? (
    formatExact(cartTotals.exact.subtotal)
  ) : (
    <ProductPrice price={subtotal} inline={true} />
  );
  const totalText = cartTotals ? formatExact(cartTotals.exact.total) : subtotalText;
  const handleSkuCart = async () => {
    if (skuInput == "" || Number(qty) < 1) {
      return;
    }
    const result = await dispatch(
      addBySku({ sku: skuInput, quantity: Number(qty) }),
    );
    if (addBySku.fulfilled.match(result)) {
      successMessage(
        result.payload?.message ||
          `Added ${Number(qty)} × ${skuInput.trim()} to your cart.`,
      );
      setSkuInput("");
      setQty(1);
      dispatch(fetchCartList());
    } else {
      //  errorMessage(result.payload.message);
    }
  };

  return (
   <div className="hidden xl:block w-full max-w-[28%] border border-line bg-card-bg shrink-0 p-4.5 sticky top-4 self-start max-h-[calc(100vh-2rem)] overflow-hidden">
      <h2 className="text-text-secondary text-2xl lg:text-[22px] text-center pb-4 border-b border-gray-200">
        Your Cart
      </h2>

      <div className="bg-white  border-gray-200">
        {cart.length === 0 && (
          <div className="bg-white border-b border-gray-200">
            <p className="text-text-placeholder text-[14px] text-center py-4.5">
              Your Cart Is Empty.
            </p>
          </div>
        )}
        {cart.length > 0 && (
          <div className=" relative max-h-[420px] overflow-y-auto">
            {cart.map((item) => {
              const { productName, sku, imageSrc, imageAlt, price } =
                getProductInfo(item);
              return (
                <div
                  key={item.id}
                  className="py-[14px] pr-[14px] flex gap-3"
                >
                  <div className="shrink-0">
                    <Image
                      src={imageSrc}
                      alt={imageAlt}
                      width={56}
                      height={56}
                      className="object-contain w-18 h-18"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-text-secondary text-[14px] leading-snug line-clamp-2 min-w-0 break-words">
                      {productName}
                    </p>
                    <p className="text-text-secondary text-[14px] mt-1 truncate">
                      {sku}
                    </p>
                    <LineDetails item={item} />
                    <StockPositionLines
                      stockPosition={item.stockPosition}
                      quantity={item.quantity}
                    />

                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <div className="w-[44px] h-[44px] border border-gray-300 overflow-hidden bg-white shrink-0">
                        {qtyInput(item)}
                      </div>
                      <span className="text-brand-primary text-[14px] whitespace-nowrap">
                        <span className="text-text-secondary">×</span>{" "}
                        <ProductPrice price={price} inline={true} />
                      </span>
                      <button
                        type="button"
                        onClick={() => confirmDelete(item)}
                        className="relative tap-area ml-auto shrink-0 w-6 h-6 rounded-full bg-confirmation text-text-on-brand flex items-center justify-center"
                        aria-label="Remove item"
                      >
                        <X size={14} strokeWidth={3} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {(loading || cartLoading || updatingQty) && <CartLoadingOverlay />}
          </div>
        )}
      </div>

      <div className="space-y-4 bg-white">
        <div className="flex gap-0 border border-gray-300 rounded overflow-hidden mt-4.5">
          <input
            aria-label="Add SKU to Cart"
            type="text"
            value={skuInput}
            onChange={(e) => setSkuInput(e.target.value)}
            placeholder="Add SKU to Cart"
            className="flex-1 min-w-0 h-[42px] pl-2 border-0 border-r border-gray-300 text-gray-800 text-sm outline-none focus:ring-2 focus:ring-brand-primary focus:ring-inset"
          />
          <div className="flex items-center justify-center mx-auto text-center w-16 h-[42px] border-0 border-r border-gray-300 bg-white">
            <input
              aria-label="SKU quantity"
              type="number"
              min={1}
              value={qty}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                setQty(Math.max(1, parseInt(e.target.value, 10) || 1))
              }
              className="w-full h-full text-gray-800 text-lg bg-transparent text-center outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              style={{ appearance: "textfield" }}
            />
          </div>
          <button
            type="button"
            onClick={handleSkuCart}
            disabled={loading}
            className="h-[42px] bg-confirmation hover:bg-confirmation-hover-light text-text-on-brand text-[14px] shrink-0 px-4 disabled:opacity-70"
          >
            {loading ? "loading" : "Add"}
          </button>
        </div>
      </div>

      <div className="space-y-2 text-[14px] text-gray-800 py-4">
        <div className="flex justify-between text-[14px] border-t border-gray-200 pt-3">
          <span>Total Items:</span>
          <span>{totalItems}</span>
        </div>
        <div className="flex justify-between text-[14px] border-t border-gray-200 pt-3">
          <span>Subtotal:</span>
          <span>
            {subtotalText}
          </span>
        </div>
        {cartTotals && cartTotals.shipping.minor > 0 && (
          <div className="flex justify-between text-[14px] border-t border-gray-200 pt-3">
            <span>Shipping:</span>
            <span>{formatExact(cartTotals.exact.shipping)}</span>
          </div>
        )}
        {cartTotals && cartTotals.discount.minor > 0 && (
          <div className="flex justify-between text-[14px] border-t border-gray-200 pt-3">
            <span>Discount:</span>
            <span>-{formatExact(cartTotals.exact.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-[14px] border-t border-gray-200 pt-3">
          <span>Grand total:</span>
          <span>
            {quoteLoading ? <TotalSpinner /> : totalText}
          </span>
        </div>
      </div>

      <div className="flex gap-2">
        <Link
          href="/cart"
          className="font-button flex-1 h-[37.58px] flex items-center justify-center rounded-[4px] border border-line bg-card-bg text-text-secondary text-[14px] font-light hover:bg-surface-soft"
        >
          View Cart
        </Link>
        {canPurchase && (
        <button
          type="button"
          onClick={() => {
            if (cart.length === 0) {
              errorMessage("Your cart is empty");
              return;
            }
            router.push("/checkout");
          }}
          className="font-button flex-1 h-[37.58px] rounded-[4px] bg-confirmation hover:bg-confirmation-hover-light text-text-on-brand text-[14px] font-light"
        >
          Check out
        </button>
        )}
      </div>
    </div>
  );
}
