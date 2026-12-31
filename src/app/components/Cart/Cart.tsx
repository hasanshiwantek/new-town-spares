"use client";
import { useCartRate } from "@/hooks/useFormatPrice";
import {
  draftAddressOf,
  useDraftCustomItems,
} from "@/hooks/useDraftCustomItems";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { StatusMessage } from "@/components/common/statusMessage";
import { cn } from "@/lib/utils";
import { customerLogout, logout } from "@/redux/slices/authSlice";
import { fetchCartList, setDraftAddress } from "@/redux/slices/cartsSlice";
import {
  fetchLoadSavedQuote,
  removeCoupon,
  removeManualDiscount,
} from "@/redux/slices/couponSlice";
import { destinationsFromQuote } from "@/lib/savedQuoteDestinations";
import {
  resetMultiAddress,
  setDestinations,
  setIsMultiAddress,
} from "@/redux/slices/multiAddressSlice";
import {
  addShippingCost,
  fetchShippingRate,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import CartList from "./CartList";
import CartLoadingOverlay from "./CartLoadingOverlay";
import OrderSummary from "./OrderSummary";
import SaveCartToList from "./SaveCartToList";

const Cart = () => {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const action = searchParams.get("action");
  const quoteToken = searchParams.get("quoteToken");
  const shouldLoadQuote = action === "loadSavedQuote" && !!quoteToken;
  const auth = useAppSelector((state: RootState) => state?.auth);
  const router = useRouter();
  const cart = useAppSelector((state: RootState) => state.carts.items);
  // A draft order's custom products, shown after the cart's products
  const draftCustomItems = useDraftCustomItems();
  const {
    loading: cartUpdating,
    cartLoading,
    loaded: cartLoaded,
  } = useAppSelector((state: RootState) => state.carts);
  const cartBusy = !cartLoaded || cartUpdating || cartLoading;
  const isLoggedIn = Boolean(auth?.isAuthenticated);
  const hasItems = cart?.length > 0 || draftCustomItems.length > 0;
  // The summary keeps its column while the cart loads, so a reload and a cart
  // change show the same layout. Only a cart known to be empty goes without it.
  const showSummary = hasItems || cartBusy;
  const totalItems =
    (cart?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0) +
    draftCustomItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const toCartRate = useCartRate();
  const [quoteLoading, setQuoteLoading] = useState(shouldLoadQuote);
  const [quoteUnavailable, setQuoteUnavailable] = useState(false);

  // load-saved-quote returns the draft's shipping method without saving it on
  // the cart, so checkout would fall back to the first rate
  const saveQuoteShipping = async (quote: any, cartItems: any[]) => {
    const rate = quote?.shippingMethod;
    const address = quote?.shippingFormData;
    if (!rate?.method_id || !rate?.service_type) return;
    if (!address?.country || !cartItems?.length) return;
    const shipping: any = {
      country: address.country,
      city: address.city,
      state: address.state,
      zip: address.zip,
      cartId: cartItems.map((item) => item.id),
      rate: toCartRate(rate),
    };
    await dispatch(addShippingCost(shipping));
    await dispatch(fetchShippingRate());
  };

  useEffect(() => {
    if (!shouldLoadQuote || !quoteToken) return;
    setQuoteLoading(true);
    dispatch(fetchLoadSavedQuote(quoteToken))
      .unwrap()
      .then(async (res) => {
        const response = res?.data;
        if (auth?.user?.id != response?.customer?.id) return;
        const list: any = await dispatch(fetchCartList());
        const rows: any[] = list.payload?.data ?? [];
        // Multi-address draft: checkout opens on "Ship to multiple
        // addresses" with the draft's addresses and items per address
        const destinations = destinationsFromQuote(
          response,
          rows.map((row) => ({
            id: row?.productId ?? row?.product?.id,
            quantity: Number(row?.quantity) || 0,
          })),
        );
        dispatch(resetMultiAddress());
        if (destinations) {
          dispatch(setDestinations(destinations));
          dispatch(setIsMultiAddress(true));
        } else {
          dispatch(setIsMultiAddress(false));
          await saveQuoteShipping(response, rows);
        }
        // A reload would load the draft again over the shopper's changes
        window.history.replaceState(null, "", "/cart");

        dispatch(setDraftAddress(draftAddressOf(response)));
        if (response?.isCustomOnly === true) router.push("/checkout");
      })
      .catch((error) => {
        // A deleted, wrong or already ordered draft: say so and stay here
        if (!error?.needsSignIn) {
          setQuoteUnavailable(true);
          window.history.replaceState(null, "", "/cart");
          return;
        }
        if (error) {
          dispatch(removeCoupon());
          dispatch(removeManualDiscount());
          if (auth?.isAuthenticated) {
            dispatch(customerLogout()).unwrap();
          }
          dispatch(logout());
          window.location.href = `/auth/login?action=loadSavedQuote&quoteToken=${encodeURIComponent(quoteToken)}`;
        }
      })
      .finally(() => setQuoteLoading(false));
  }, [shouldLoadQuote, quoteToken]);

  return (
    <main className="w-full flex justify-center py-4">
      <div className="w-full flex flex-col">
        <div className="w-full">
          <div className=" hidden md:flex text-[13px]">
            <Link
              href="/"
              className="hover:text-confirmation-soft transition-colors mx-1 text-text-secondary text-[13px] underline"
            >
              Home
            </Link>
            <span className="mx-4">/</span>
            <span className="mx-1 text-text-secondary text-[13px]">
              Your Cart
            </span>
          </div>

          <p className="text-text-secondary text-[28px] leading-[33.6px] font-normal my-[26.25px]">
            {/* Not "0 items" before the cart is known */}
            {!cartLoaded && !hasItems
              ? "Your Cart"
              : `Your Cart (${totalItems} ${totalItems === 1 ? "item" : "items"})`}
          </p>
        </div>

        {quoteUnavailable && (
          <StatusMessage
            message="This quote is no longer available. Please contact us for a new one."
            variant="error"
          />
        )}

        <div className="flex flex-col min-[801px]:items-end min-[1261px]:items-start min-[1261px]:flex-row w-full gap-6 min-[1261px]:gap-[21px]">
          <div
            className={cn("w-full", showSummary && "min-[1261px]:w-[68.3%]")}
          >
            <CartList />
            {isLoggedIn ? (
              <>{cart?.length > 0 && false ? <SaveCartToList /> : null}</>
            ) : (
              <div className="flex justify-center sm:justify-end mt-[21px]">
                <Link
                  href="/auth/login"
                  className="hover:text-confirmation-soft transition-colors mx-1 text-text-secondary text-[14px] underline"
                >
                  Sign in to save your cart
                </Link>{" "}
              </div>
            )}
          </div>

          {showSummary && (
            <div className="relative w-full min-[801px]:w-[49.9%] min-[1261px]:w-[30%]">
              <OrderSummary />
              {(cartBusy || quoteLoading) && <CartLoadingOverlay />}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};

export default Cart;
