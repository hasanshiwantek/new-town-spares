"use client";
import { useCartRate } from "@/hooks/useFormatPrice";
import {
  draftAddressOf,
  useDraftCustomItems,
} from "@/hooks/useDraftCustomItems";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { StatusMessage } from "@/components/common/statusMessage";
import { transferCart } from "@/lib/api/transferCart";
import axiosInstance from "@/lib/axiosInstance";
import { cn } from "@/lib/utils";
import { customerLogout, logout } from "@/redux/slices/authSlice";
import { fetchCartList, setDraftAddress } from "@/redux/slices/cartsSlice";
import {
  applyCoupon,
  fetchLoadSavedQuote,
  fetchMyCouponUsage,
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
import { errorMessage, successMessage } from "@/utils/message";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import CartList from "./CartList";
import CartLoadingOverlay from "./CartLoadingOverlay";
import OrderSummary from "./OrderSummary";
import SaveCartToList from "./SaveCartToList";

const RECOVER_LINK_INVALID = "This link is invalid or has expired.";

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
  // Abandoned cart email link: the middleware sends /cart/recover here
  const recoverToken = searchParams.get("recoverToken");
  const [recovering, setRecovering] = useState(recoverToken !== null);
  const [recoverError, setRecoverError] = useState("");
  const recoverStarted = useRef(false);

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
            id: row?.product?.id ?? row?.productId,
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

  // The email's coupon, applied for the shopper. The cart opens without it
  // when it has expired or doesn't fit the cart.
  const applyRecoveredCoupon = async (couponCode: string, rows: any[]) => {
    const usage = await dispatch(fetchMyCouponUsage())
      .unwrap()
      .catch(() => null);
    // The link was opened before: the coupon is already on this cart
    if (
      usage?.activeUsage?.couponCode?.toLowerCase() === couponCode.toLowerCase()
    )
      return;
    try {
      await dispatch(
        applyCoupon({
          couponCode,
          total: rows.reduce(
            (sum, row) =>
              sum + Number(row?.product?.price ?? 0) * Number(row?.quantity),
            0,
          ),
          cart: rows.map((row) => ({
            id: row?.product?.id ?? row?.productId,
            quantity: Number(row?.quantity) || 1,
          })),
        }),
      ).unwrap();
      successMessage(`Coupon ${couponCode} applied to your cart.`);
    } catch (error) {
      errorMessage(`Coupon ${couponCode} couldn't be applied: ${error}`);
    }
  };

  const recoverCart = async (token: string) => {
    if (!token) return setRecoverError(RECOVER_LINK_INVALID);

    let data: any;
    try {
      const res = await axiosInstance.get("web/abandoned-cart/recover", {
        params: { token },
      });
      data = res.data?.data;
    } catch (error: any) {
      return setRecoverError(
        error?.response?.data?.message ||
          "We couldn't restore your cart. Please open the link again.",
      );
    }

    if (!data?.cartAvailable) {
      return setRecoverError(
        "This cart is no longer available. Its items may have been ordered or removed.",
      );
    }

    if (data.requiresLogin) {
      if (!isLoggedIn) {
        // Sign-in comes back here with the same token
        window.location.replace(
          `/auth/login?recoverToken=${encodeURIComponent(token)}`,
        );
        return "leaving";
      }
      if (auth?.user?.email?.toLowerCase() !== data.email?.toLowerCase()) {
        return setRecoverError(
          "This cart belongs to another account. Sign out and open the link again.",
        );
      }
    } else if (data.sessionId) {
      // Saved as is: getSessionId() sends the stored text unparsed
      localStorage.setItem("sessionId", data.sessionId);
      // Signed in, the account's cart shows: move the guest cart into it
      if (isLoggedIn && auth?.token) {
        await transferCart({ token: auth.token }).catch(() =>
          setRecoverError(
            "We couldn't restore your cart. Please open the link again.",
          ),
        );
      }
    }

    const list: any = await dispatch(fetchCartList());
    const rows: any[] = list.payload?.data ?? [];
    if (data.couponCode && rows.length) {
      await applyRecoveredCoupon(data.couponCode, rows);
    }
  };

  // Waits for the page's own first cart load: finishing later, it would put
  // the old session's cart back over the restored one
  useEffect(() => {
    if (recoverToken === null || !cartLoaded || recoverStarted.current) return;
    recoverStarted.current = true;
    recoverCart(recoverToken).then((result) => {
      if (result === "leaving") return;
      window.history.replaceState(null, "", "/cart");
      setRecovering(false);
    });
  }, [recoverToken, cartLoaded]);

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
            {recovering || (!cartLoaded && !hasItems)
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

        {recoverError && (
          <>
            <StatusMessage message={recoverError} variant="error" />
            
          </>
        )}

        {/* Mounted once the cart is restored, so they load its coupon and
            shipping, not those of the session before it */}
        {recovering ? (
          <div role="status" className="relative w-full min-h-[300px]">
            <span className="sr-only">Restoring your cart</span>
            <CartLoadingOverlay />
          </div>
        ) : (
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
        )}
      </div>
    </main>
  );
};

export default Cart;
