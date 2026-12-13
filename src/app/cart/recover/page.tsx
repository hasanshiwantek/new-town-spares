"use client";

// "Complete Your Order" link of abandoned cart saver emails:
// /cart/recover?token=...&couponCode=...
// Restores the shopper's cart (a guest's cart on any device or browser),
// applies the email's coupon, then opens the cart.
import axiosInstance from "@/lib/axiosInstance";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { applyCoupon, fetchMyCouponUsage } from "@/redux/slices/couponSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { setInStorage } from "@/utils/storage";
import { successMessage } from "@/utils/message";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

type RecoverData = {
  shopperType: "guest" | "customer";
  sessionId: string | null;
  requiresLogin: boolean;
  email: string;
  couponCode: string | null;
  cartAvailable: boolean;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty" }
  | { kind: "login"; email: string; couponCode: string | null };

function RecoverCart() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isLoggedIn = useAppSelector((state: RootState) => !!state.auth?.token);
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = searchParams.get("token") || "";
    const linkCoupon = searchParams.get("couponCode");

    const recover = async () => {
      if (!token) {
        setView({ kind: "error", message: "This link is invalid or has expired." });
        return;
      }

      let data: RecoverData;
      try {
        const res = await axiosInstance.get("web/abandoned-cart/recover", {
          params: { token },
        });
        data = res.data?.data;
      } catch (error: any) {
        setView({
          kind: "error",
          message:
            error?.response?.data?.message || "This link is invalid or has expired.",
        });
        return;
      }

      const couponCode = data.couponCode || linkCoupon || null;

      // Guest: continue with the cart's guest session from now on.
      if (data.shopperType === "guest" && data.sessionId) {
        setInStorage("sessionId", data.sessionId);
      }

      if (data.requiresLogin) {
        setView({ kind: "login", email: data.email, couponCode });
        return;
      }

      if (!data.cartAvailable) {
        setView({ kind: "empty" });
        return;
      }

      const cartRes: any = await dispatch(fetchCartList()).unwrap().catch(() => null);
      const items: any[] = cartRes?.data ?? [];

      if (couponCode && items.length > 0) {
        const cart = items.map((item) => ({
          id: item.product?.id ?? item.productId,
          quantity: item.quantity,
        }));
        const total = items.reduce(
          (sum, item) => sum + Number(item.product?.price ?? 0) * Number(item.quantity ?? 1),
          0,
        );
        try {
          await dispatch(applyCoupon({ couponCode, total, cart })).unwrap();
          await dispatch(fetchMyCouponUsage());
          successMessage(`Coupon ${couponCode} applied.`);
        } catch {
          // The coupon may have expired or no longer apply: the cart still opens.
        }
      }

      router.replace("/cart");
    };

    recover();
  }, [dispatch, router, searchParams]);

  return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center">
      {view.kind === "loading" && <p className="text-gray-600">Restoring your cart…</p>}

      {view.kind === "error" && (
        <>
          <h1 className="text-2xl font-medium mb-3">We couldn&apos;t restore your cart</h1>
          <p className="text-gray-600 mb-6">{view.message}</p>
          <Link href="/" className="text-[#f04e23] underline">
            Continue shopping
          </Link>
        </>
      )}

      {view.kind === "empty" && (
        <>
          <h1 className="text-2xl font-medium mb-3">This cart is no longer available</h1>
          <p className="text-gray-600 mb-6">
            The items may have been ordered or removed.
          </p>
          <Link href="/" className="text-[#f04e23] underline">
            Continue shopping
          </Link>
        </>
      )}

      {view.kind === "login" && (
        <>
          <h1 className="text-2xl font-medium mb-3">Sign in to see your cart</h1>
          <p className="text-gray-600 mb-2">
            Your cart is saved to your account{view.email ? ` (${view.email})` : ""}.
          </p>
          {view.couponCode && (
            <p className="text-gray-600 mb-2">
              Use coupon code <strong>{view.couponCode}</strong> at checkout.
            </p>
          )}
          <Link
            href={isLoggedIn ? "/cart" : "/auth/login"}
            className="inline-block mt-4 px-6 py-2 bg-[#f04e23] text-white rounded"
          >
            {isLoggedIn ? "Open cart" : "Sign in"}
          </Link>
        </>
      )}
    </div>
  );
}

export default function RecoverCartPage() {
  return (
    <main>
      <Suspense fallback={<p className="text-center py-16">Restoring your cart…</p>}>
        <RecoverCart />
      </Suspense>
    </main>
  );
}
