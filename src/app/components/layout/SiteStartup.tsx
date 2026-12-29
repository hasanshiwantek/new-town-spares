"use client";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { transferCart } from "@/lib/api/transferCart";
import { apiFetch } from "@/lib/apiFetch";
import {
  checkAuthToken,
  customerProfile,
  verifyMagicLink,
} from "@/redux/slices/authSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import {
  fetchCountryCurrency,
  fetchCurrencies,
} from "@/redux/slices/currencySlice";
import { fetchLogos } from "@/redux/slices/homeSlice";
import { fetchInventorySettings } from "@/redux/slices/inventorySlice";
import {
  clearStoreCredit,
  fetchStoreCredit,
} from "@/redux/slices/storeCreditSlice";
import {
  getStoreProfile,
  getStoreSetting,
  visitorSession,
} from "@/redux/slices/storeFrontSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import { getPersistedAuth, getSessionId, setInStorage } from "@/utils/storage";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ConfirmationModal from "../modal/confirmationModal";

// What every page needs on load, checkout included: visitor session, sign-in
// check, cart, currencies, store settings, logo and sign-in links. Mounted
// once in the root layout, so it must not depend on the store header or
// footer (checkout has neither).
const SiteStartup = () => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramsToken = searchParams.get("token");
  const paramsActiontoken = searchParams.get("actiontoken");
  const auth = useAppSelector((state: RootState) => state?.auth);
  const currencyStatus = useAppSelector(
    (state: RootState) => state.currency.status,
  );
  const verifiedToken = useRef<string | null>(null);
  const handledLoginToken = useRef<string | null>(null);
  const [tokenLogin, setTokenLogin] = useState<{
    token: string;
    email: string;
    name: string;
  } | null>(null);
  const [tokenLoginLoading, setTokenLoginLoading] = useState(false);

  // Runs before the data-fetch effect below so a brand-new visitor's first
  // requests already carry the X-Session-ID header.
  useEffect(() => {
    let sessionId = getSessionId();
    if (!sessionId) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      sessionId = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      setInStorage("sessionId", sessionId);
    }
    dispatch(visitorSession({ sessionId }));
  }, []);

  useEffect(() => {
    if (getPersistedAuth()?.token) dispatch(checkAuthToken());
  }, []);

  useEffect(() => {
    dispatch(fetchCartList());
    dispatch(getStoreProfile());
    dispatch(getStoreSetting());
    dispatch(fetchInventorySettings());
    dispatch(fetchLogos());
  }, []);

  // The store credit shown in the header and My Account: loaded on every page
  // load (placing an order ends in one, so the new balance shows) and sign-in
  const isAuthenticated = !!auth?.isAuthenticated;
  const authToken = auth?.token;
  useEffect(() => {
    if (isAuthenticated && authToken) dispatch(fetchStoreCredit(authToken));
    else dispatch(clearStoreCredit());
  }, [isAuthenticated, authToken, dispatch]);

  useEffect(() => {
    if (currencyStatus === "idle") {
      dispatch(fetchCurrencies());
    }
    // First visit: switch to the currency mapped to the shopper's country
    // (the thunk skips itself once done or after the shopper picks one)
    if (currencyStatus === "succeeded") {
      dispatch(fetchCountryCurrency());
    }
  }, [currencyStatus, dispatch]);

  useEffect(() => {
    if (!paramsToken) return;

    if (pathname?.startsWith("/auth/")) return;
    if (handledLoginToken.current === paramsToken) return;
    handledLoginToken.current = paramsToken;

    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("token");
    window.history.replaceState(
      null,
      "",
      cleanUrl.pathname + cleanUrl.search + cleanUrl.hash,
    );

    const lookUpAccount = async () => {
      try {
        const res = await apiFetch("web/customer-profile", {
          token: paramsToken,
        });
        if (!res.ok) throw new Error(`Profile lookup failed: ${res.status}`);
        const body = await res.json();
        const customer = body?.customer || body?.user || body?.data?.customer;
        if (!customer?.email) throw new Error("Profile has no email");
        setTokenLogin({
          token: paramsToken,
          email: customer.email,
          name: [customer.firstName, customer.lastName]
            .filter(Boolean)
            .join(" "),
        });
      } catch {
        errorMessage("This sign-in link is invalid or has expired.");
      }
    };
    lookUpAccount();
  }, [paramsToken, pathname]);

  const confirmTokenLogin = async () => {
    if (!tokenLogin) return;
    setTokenLoginLoading(true);
    setInStorage("persist:auth", { token: tokenLogin.token });
    const result = await dispatch(customerProfile());
    if (customerProfile.fulfilled.match(result)) {
      dispatch(fetchCartList());
      window.location.href = "/my-account/orders";
      return;
    }
    setTokenLoginLoading(false);
    setTokenLogin(null);
    errorMessage("This sign-in link is invalid or has expired.");
  };

  useEffect(() => {
    if (!paramsActiontoken) return;
    if (verifiedToken.current === paramsActiontoken) return;
    verifiedToken.current = paramsActiontoken;

    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("actiontoken");
    window.history.replaceState(
      null,
      "",
      cleanUrl.pathname + cleanUrl.search + cleanUrl.hash,
    );

    dispatch(verifyMagicLink({ token: paramsActiontoken }))
      .unwrap()
      .then((res) => {
        const token = res?.token;
        const fetchCartListInner = async () => {
          try {
            await transferCart({ token });
            await dispatch(fetchCartList())
              .unwrap()
              .then((res) => {
                if (res?.data?.length > 0) {
                  router.push("/checkout");
                } else {
                  router.push("/my-account/orders");
                }
              });
          } catch (error) {
            console.error("Cart transfer failed:", error);
          }
        };
        if (token) {
          fetchCartListInner();
        }
      })
      .catch((msg) => {
        errorMessage(msg || "Magic link is invalid or expired");
      });
  }, [paramsActiontoken, dispatch, router]);

  return (
    <ConfirmationModal
      open={!!tokenLogin}
      onOpenChange={(open) => {
        if (!open && !tokenLoginLoading) setTokenLogin(null);
      }}
      loading={tokenLoginLoading}
      variant="warning"
      title="Sign in to this account?"
      description={
        tokenLogin
          ? `This link signs you in as ${tokenLogin.name ? `${tokenLogin.name} (${tokenLogin.email})` : tokenLogin.email}.` +
            (auth?.isAuthenticated && auth?.user?.email !== tokenLogin.email
              ? ` You'll be signed out of ${auth?.user?.email}.`
              : "") +
            " Only continue if you expected this."
          : ""
      }
      onConfirm={confirmTokenLogin}
    />
  );
};

export default SiteStartup;
