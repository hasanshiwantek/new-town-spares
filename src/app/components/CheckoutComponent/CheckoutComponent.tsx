"use client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ENV_CONFIG } from "@/config/envConfig";
import { CheckCircle2 } from "lucide-react";
import {
  useCartRate,
  useChargeCurrency,
  useMoney,
  useOrderTotals,
} from "@/hooks/useFormatPrice";
import {
  buildCalculateRequest,
  buildSingleCalculateRequest,
  toCalculateDestinations,
  useOrderCalculate,
  type CalculateInput,
} from "@/hooks/useOrderCalculate";
import { useDestinationRates } from "@/hooks/useDestinationRates";
import {
  draftCustomItemsBaseTotal,
  useDraftCustomItems,
} from "@/hooks/useDraftCustomItems";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useStoreCreditUsable } from "@/hooks/useStoreCredit";
import type { StripeCheckoutConfig } from "@/hooks/useStorefrontPaymentMethods";
import { HttpStatusEnum } from "@/const/httpStatus";
import { apiFetch } from "@/lib/apiFetch";
import axiosInstance from "@/lib/axiosInstance";
import { formatAmount, money, rateCurrency, toMajor } from "@/lib/money";
import {
  needsRecalculation,
  placeOrderErrorMessage,
} from "@/lib/placeOrderError";
import { cn, isEmpty } from "@/lib/utils";
import {
  clearCart,
  decreaseQty,
  increaseQty,
  removeFromCart,
} from "@/redux/slices/cartsSlice";
import {
  applyCoupon,
  fetchMyCouponUsage,
  removeCoupon,
  removeManualDiscount,
} from "@/redux/slices/couponSlice"; // ADD THIS
import { destinationsFromSavedForm } from "@/lib/savedQuoteDestinations";
import {
  resetMultiAddress,
  setCompletedDestinations,
  setDestinations,
  setIsMultiAddress,
} from "@/redux/slices/multiAddressSlice";
import { setLastOrder } from "@/redux/slices/orderslice";
import {
  addShippingCost,
  checkoutFormSave,
  couponDestinationOf,
  fetchShippingRate,
  fetchShippingRates,
  getCheckoutForm,
  oldestAddressOf,
  removeShippingRate,
  resetShippingRates,
  savedFormOf,
  setShippingRates,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import { Elements, useElements, useStripe } from "@stripe/react-stripe-js";
import type {
  Stripe,
  StripeElements,
  StripeElementsOptions,
} from "@stripe/stripe-js";
import { City } from "country-state-city";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
// Import step components
import {
  useShippingCountries,
  hasRequiredRegion,
  useShippingStates,
} from "@/hooks/useShippingLocations";
import useStorefrontPaymentMethods from "@/hooks/useStorefrontPaymentMethods";
import useStripeCheckoutSession from "@/hooks/useStripeCheckoutSession";
import { getDetectedCountry } from "@/lib/detectCountry";
import {
  completeCheckoutSession,
  ordersOf,
  rememberCheckoutSession,
} from "@/lib/stripeCheckoutCompletion";
import { setCartQuote } from "@/redux/slices/cartQuoteSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import { subscribeNewsletter } from "@/redux/slices/contactSlice";
import { fetchCustomerAddress } from "@/redux/slices/myaccountSlice";
import { errorMessage, infoMessage, successMessage } from "@/utils/message";
import BillingStep from "./Billingstep";
import CheckoutMultipleOrderSummary from "./CheckoutMultipleOrderSummary";
import CheckoutOrderSummary from "./CheckoutOrderSummary";
import CheckoutSkeleton from "./CheckoutSkeleton";
import CustomerStep from "./CustomerStep";
import LinkExpressCheckout, {
  type LinkExpressAddress,
  type LinkExpressResult,
} from "./LinkExpressCheckout";
import PaymentStep from "./Paymentstep";
import type { PaymentWalletType } from "./PaymentWalletButton";
import PlacingOrderOverlay from "./PlacingOrderOverlay";
import ShippingStep, {
  calculatePackage,
  getSavedShippingRate,
} from "./Shippingstep";
import { stripeInstanceFor, type StripeConfirm } from "./StripeCheckoutSection";
import { stripeAppearance, stripeFonts } from "./stripeElementStyles";

// The payment method code of an order paid entirely with store credit
const STORE_CREDIT_METHOD = "store_credit";
function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);

  return {
    firstName: parts.shift() || "",
    lastName: parts.join(" "),
  };
}

// Payment Element without a PaymentIntent up front: checkout keeps the
// amount/currency current (elements.update) and turns the customer's choice
// into a PaymentMethod for place-order.
// The methods offered must be the ones place-order charges: the store's
// Payment Method Configuration when it has one, otherwise card (which also
// carries Apple Pay / Google Pay) plus Link when the store turned it on.
// Anything else (bank redirects, BNPL) would be refused at place-order.
const stripeElementsOptionsFor = (
  config?: StripeCheckoutConfig | null,
): StripeElementsOptions => {
  const base = {
    mode: "payment" as const,
    amount: 100,
    currency: "usd",
    paymentMethodCreation: "manual" as const,
    fonts: stripeFonts,
    appearance: stripeAppearance,
  };
  const configurationId = config?.paymentMethodConfigurationId;
  if (configurationId) {
    return {
      ...base,
      paymentMethodConfiguration: configurationId,
      excludedPaymentMethodTypes: ["klarna"],
    };
  }
  return {
    ...base,
    paymentMethodTypes: config?.options.link ? ["card", "link"] : ["card"],
  };
};

// One per place-order attempt (the backend replays, never repeats, a request
// sent again with the same key)
const newIdempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// The Stripe instance and Elements of the payment step's own provider (on the
// store's Stripe account), handed up to the form for submit and amount updates
type StripeHandles = { stripe: Stripe | null; elements: StripeElements | null };
const StripeHandlesBridge = ({
  onChange,
}: {
  onChange: (handles: StripeHandles) => void;
}) => {
  const stripe = useStripe();
  const elements = useElements();
  useEffect(() => {
    onChange({ stripe, elements });
    return () => onChange({ stripe: null, elements: null });
  }, [stripe, elements, onChange]);
  return null;
};

// Stripe for payment methods that place-order charges: the store's account for
// this currency (publishableKey + stripeAccountId from web/payment-methods)
const storeStripeAccountOf = (config?: StripeCheckoutConfig | null) => {
  if (!config) return null;
  const { publishableKey, stripeAccountId } = config;
  return {
    key: `${publishableKey || ""}|${stripeAccountId || ""}`,
    stripe: stripeInstanceFor(publishableKey, stripeAccountId),
  };
};

// Billing name, phone and address for Stripe. The Payment Element doesn't
// collect name or address (paymentElementFields), so Stripe needs every field
// here. Billing fields can be empty when billing is the same as shipping, so
// fall back to the shipping address.
function billingContactOf(data: CheckoutFormValues) {
  const useBilling = !!data.billingCountry;
  const pick = (billing?: string, shipping?: string) =>
    ((useBilling ? billing : shipping) || "").trim();
  return {
    name: useBilling
      ? `${data.billingFirstName || ""} ${data.billingLastName || ""}`.trim()
      : `${data.firstName || ""} ${data.lastName || ""}`.trim(),
    phone: pick(data.billingPhone, data.phone),
    address: {
      line1: pick(data.billingAddress1, data.address1),
      line2: pick(data.billingAddress2, data.address2),
      city: pick(data.billingCity, data.city),
      state: pick(data.billingState, data.state),
      postal_code: pick(data.billingZip, data.zip),
      country: pick(data.billingCountry, data.country) || "US",
    },
  };
}

interface CheckoutFormValues {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  country: string;
  state: string;
  zip: string;
  shippingMethod: string;
  orderComment: string;
  paymentMethod: string;
  paymentMethodId?: string;
  // Checkout Sessions flow: the Stripe Checkout Session that was paid
  checkoutSessionId?: string;
  addressLine1: string;
  addressLine2: string;

  billingSame: boolean;
  billingFirstName: string;
  billingLastName: string;
  billingCompany: string;
  billingPhone: string;
  billingAddress1: string;
  billingAddress2: string;
  billingCity: string;
  billingCountry: string;
  billingState: string;
  billingZip: string;
  newsletter?: boolean;

  //
  ipAddress: string;
  isSaveAddressForShipping?: boolean;
  isSaveAddressForBilling?: boolean;
}

// Inner component that uses Stripe hooks
const CheckoutForm = () => {
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state: RootState) => state?.carts?.items);
  const { loading, redirectToCart, cartLoading } = useAppSelector(
    (state: RootState) => state?.carts,
  );
  // A draft order's custom products: shown and priced (by the backend) with
  // the order, never sent in products[]
  const draftCustomItems = useDraftCustomItems();
  // Something to check out: cart products, or a draft's custom products
  // (a draft can have only custom products)
  const hasOrderItems = cart?.length > 0 || draftCustomItems.length > 0;
  // The address of a draft with only custom products (null for other carts)
  const savedDraftAddress = useAppSelector(
    (state: RootState) => state.carts.draftAddress,
  );
  const draftAddress =
    !cart?.length && draftCustomItems.length > 0 ? savedDraftAddress : null;
  // The cart has loaded: it has items, or the fetch came back empty/failed
  // (the slice sets redirectToCart then)
  const cartReady =
    hasOrderItems || (!cartLoading && redirectToCart === "true");
  const auth = useAppSelector((state: RootState) => state?.auth);

  // ADD COUPON STATE FROM REDUX
  const { appliedCoupon, discountAmount, manualDiscount } = useAppSelector(
    (state: RootState) => state.coupon,
  );
  const discountTotal = Number(discountAmount) + Number(manualDiscount);

  const hasRestoredRef = useRef(false);
  // The saved-rate request started on mount, for the restore to reuse
  const savedRatePromiseRef = useRef<Promise<any> | null>(null);
  // The signed-in shopper's saved addresses (web/customer-address/list)
  const customerAddressPromiseRef = useRef<Promise<any> | null>(null);
  const isRestoringRef = useRef(true);
  // Show skeleton until the saved checkout form has been restored
  const [isCheckoutReady, setIsCheckoutReady] = useState(false);

  const [promoCode, setPromoCode] = useState("");
  const [promoError, setPromoError] = useState("");

  const [currentStep, setCurrentStep] = useState(1);

  // When a step completes, the previous one collapses to a summary and the
  // page gets much shorter, so the browser clamps the scroll position and
  // leaves the shopper at the footer. Bring the newly active step into view.
  const stepRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const prevStep = useRef(currentStep);
  useEffect(() => {
    if (prevStep.current === currentStep) return;
    prevStep.current = currentStep;
    // Wait a frame so the collapsed layout is in place before measuring
    requestAnimationFrame(() => {
      const el = stepRefs.current[currentStep];
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top: Math.max(top, 0), behavior: "smooth" });
    });
  }, [currentStep]);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [itemToDelete, setItemToDelete] = useState<any | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  // The "Apply store credit" checkbox (ticked by default)
  const [applyStoreCredit, setApplyStoreCredit] = useState(true);
  const [ipAddress, setIpAddress] = useState("");
  const [orderPlaceCountry, setOrderPlaceCountry] = useState("");
  // The method open in Stripe's Payment Element ("card", "google_pay", ...)
  const [stripeMethodType, setStripeMethodType] = useState<string | null>(null);
  const {
    isMultiAddress,
    completedDestinations,
    destinations,
    destShippingRates,
    destRatesLoading,
  } = useAppSelector((state) => state.multiAddress);
  // The payment step's provider, on the store's Stripe account: the card
  // form and submit use these
  const [cardStripe, setCardStripe] = useState<StripeHandles>({
    stripe: null,
    elements: null,
  });
  const cardElements = cardStripe.elements;
  const router = useRouter();
  const emptyCartWarningShownRef = useRef(false);
  const skipEmptyCartCheckRef = useRef(false);
  // The email already subscribed at the Customer step, not sent again
  const subscribedEmailRef = useRef("");
  const user: any = localStorage.getItem("persist:auth");
  const parsedAuth = auth ? JSON.parse(user) : null;
  const token = parsedAuth?.token ? JSON.parse(parsedAuth.token) : null;
  const { shippingDetail } = useAppSelector(
    (state: any) => state?.shippingZone,
  );

  // Empty cart: nothing to check out, so go to the cart page (replace, so
  // Back doesn't return to an empty checkout). Empty means the cart list
  // came back empty, or it emptied after checkout had loaded (clearCart
  // doesn't update redirectToCart). Not after an order is placed: the
  // cart is cleared then on the way to the order page.
  const cartIsEmpty =
    !hasOrderItems &&
    !cartLoading &&
    !loading &&
    (redirectToCart === "true" || isCheckoutReady);
  // Never show the steps and a $0 summary for an empty cart: the skeleton
  // stays up until the redirect lands
  const showCheckout =
    isCheckoutReady && (hasOrderItems || skipEmptyCartCheckRef.current);
  useEffect(() => {
    if (!cartIsEmpty || skipEmptyCartCheckRef.current) {
      emptyCartWarningShownRef.current = false;
      return;
    }
    if (emptyCartWarningShownRef.current) return;
    emptyCartWarningShownRef.current = true;
    router.replace("/cart");
  }, [cartIsEmpty, router]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    trigger,
    getValues,
    clearErrors,
    setError,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    defaultValues: {
      paymentMethod: "",
      billingSame: isMultiAddress ? false : true,
      // The rest is filled once the saved form has loaded: the saved form
      // if there is one, else the signed-in account (see the restore below)
      email: auth?.user?.email || "",
      firstName: "",
      lastName: "",
      company: "",
      phone: "",
      state: "",
      country: "",
      billingCountry: "",
      newsletter: false,
    },
  });
  const watchedCountry = watch("country");
  const watchedState = watch("state");

  const watchedPaymentMethod = watch("paymentMethod") || "";
  const watchedBillingSame = watch("billingSame");
  const {
    shippingRates,
    ratesLoader,
    ratesQuoted,
    loading: shippingSaving,
    error,
  } = useAppSelector((state) => state.shippingZone);
  // Shipping is being re-quoted or re-saved (address edit, currency switch):
  // the shipping line and total aren't final yet
  // (multi-address: any current destination still being re-quoted)
  const shippingUpdating = isMultiAddress
    ? destinations.some((d) => destRatesLoading?.[d.id])
    : ratesLoader || shippingSaving;
  const { selectedCurrency, selectedCurrencyPayload } = useAppSelector(
    (state) => state.currency,
  );

  // The selected currency as the order payload sends it
  const orderCurrency = useMemo(() => {
    if (!selectedCurrencyPayload) return null;
    const { id, code, name, symbol, exchangeRate } = selectedCurrencyPayload;
    return { id, code, name, symbol, exchangeRate };
  }, [selectedCurrencyPayload]);

  const {
    display: displayCurrency,
    baseCurrency,
    toBase: moneyToUsd,
    ofRate,
  } = useMoney();
  const {
    currency: chargeCurrency,
    notReadyMessage: ratesNotReadyMessage,
    toChargeMinor,
    toChargeMajor,
  } = useChargeCurrency();
  // A rate in the store default currency, for the backend fields that are in
  // it (each rate carries its own currency: API rates the quoted one,
  // frontend-built rates the default)
  const rateToUsd = useCallback(
    (rate: any) => moneyToUsd(ofRate(rate)),
    [moneyToUsd, ofRate],
  );
  // Countries/states come from the shipping API: only where the store ships
  const { countries: countryList } = useShippingCountries();
  const {
    states: stateList,
    requiresState,
    hasPostalCodes,
    rulesReady,
  } = useShippingStates(watchedCountry);
  // ✅ State change hone pe cities
  const cityList = useMemo(() => {
    if (!watchedCountry || !watchedState) return [];
    return City.getCitiesOfState(watchedCountry, watchedState).map((c) => ({
      name: c.name,
    }));
  }, [watchedCountry, watchedState]);

  const watchedBillingCountry = watch("billingCountry");
  const watchedBillingState = watch("billingState");

  // Payment methods come from the store's payment setup, for the currency we
  // charge in. Wait for the currencies to load: until then the charge
  // currency can still change (e.g. a display-only currency → the default),
  // and each change would fetch the methods again.
  const {
    options: paymentOptions,
    loading: paymentMethodsLoading,
    error: paymentMethodsError,
  } = useStorefrontPaymentMethods(ratesNotReadyMessage ? null : chargeCurrency);

  const watchedFirstName = watch("firstName");
  const watchedLastName = watch("lastName");
  const watchedCompany = watch("company");
  const watchedPhone = watch("phone");
  const watchedAddress1 = watch("address1");
  const watchedAddress2 = watch("address2");
  const watchedCity = watch("city");
  const watchedZip = watch("zip");
  const {
    states: billingStateList,
    requiresState: billingRequiresState,
    hasPostalCodes: billingHasPostalCodes,
    rulesReady: billingRulesReady,
  } = useShippingStates(watchedBillingCountry);

  const billingCityList = useMemo(() => {
    if (!watchedBillingCountry || !watchedBillingState) return [];
    return City.getCitiesOfState(
      watchedBillingCountry,
      watchedBillingState,
    ).map((c) => ({
      name: c.name,
    }));
  }, [watchedBillingCountry, watchedBillingState]);
  // 2. watchedShippingMethod add
  const watchedShippingMethod = watch("shippingMethod");
  // Memoized calculations
  const subtotal = useMemo(() => {
    return (
      cart.reduce(
        (acc, item) => acc + Number(item.price) * (item.quantity || 1),
        0,
      ) + draftCustomItemsBaseTotal(draftCustomItems, baseCurrency)
    );
  }, [cart, draftCustomItems, baseCurrency]);

  useEffect(() => {
    const detectCountry = async () => {
      try {
        const data = await getDetectedCountry();
        if (data.country_code && !hasRestoredRef.current) {
          if (!hasRestoredRef.current) {
            setValue("country", data.country_code);
            setValue("state", data.state);

            setValue("billingCountry", data.country_code);
            setValue("billingState", data.state);
          }
        }
      } catch {
        if (!hasRestoredRef.current) {
          setValue("country", "US");
          setValue("billingCountry", "US");
        }
      }
    };
    const getShippingRates = async () => {
      // Shared with the saved-form restore below, which needs the same
      // saved rate on load: one request instead of two.
      const savedRate = dispatch(fetchShippingRate()).unwrap();
      savedRatePromiseRef.current = savedRate;
      try {
        await savedRate;
      } catch (err) {
        detectCountry();
      }
    };
    getShippingRates();
  }, [setValue]);

  useEffect(() => {
    const chosen = getValues("shippingMethod");
    const methodChosen =
      !!chosen &&
      !!shippingRates?.some(
        (rate: any) => String(rate.service_type) === String(chosen),
      );
    if (methodChosen) return;
    if (shippingDetail?.country && !hasRestoredRef.current) {
      setValue("country", shippingDetail.country);
      setValue("state", shippingDetail.state);
      setValue("city", shippingDetail.city);
      setValue("zip", shippingDetail.zip);
      // The method picked on the cart page, so its radio shows selected
      if (shippingDetail.rate?.service_type)
        setValue("shippingMethod", String(shippingDetail.rate.service_type));
    }
  }, [shippingDetail]);

  const selectedShippingRates = useMemo((): any[] => {
    if (isMultiAddress) {
      return destinations.flatMap((dest: any) => {
        if (!dest.selectedShippingMethod) return [];

        // This address's own quote only (each address is priced on its own)
        const rate = (destShippingRates[dest.id] || []).find(
          (r: any) => r.service_type === dest.selectedShippingMethod,
        );
        return rate ? [rate] : [];
      });
    }

    const savedRate = getSavedShippingRate(shippingDetail);
    // Single address — existing logic
    if (watchedShippingMethod) {
      if (!shippingRates?.length) return [];
      const selected = shippingRates.find(
        (rate: any) => rate.service_type === watchedShippingMethod,
      );
      if (selected) return [selected];
    }
    return savedRate ? [savedRate] : [];
  }, [
    isMultiAddress,
    destinations,
    destShippingRates,
    watchedShippingMethod,
    shippingRates,
    cart,
    shippingDetail,
    // frontend-built rates are tagged with it
    baseCurrency,
  ]);
  const tax = 0;

  const shipping = useMemo(
    () => selectedShippingRates.reduce((sum, r) => sum + rateToUsd(r), 0),
    [selectedShippingRates, rateToUsd],
  );

  const orderTotals = useOrderTotals({
    cart,
    manualDiscountUsd: Number(manualDiscount) || 0,
    couponDiscountUsd: Number(discountAmount) || 0,
    shippingRates: selectedShippingRates,
    taxUsd: tax,
  });

  // The backend prices the order (single and multi-address alike), and that
  // quote is what the summary shows, Stripe charges and the order records.
  // Multi-address: order-calculate gets isMultiAddress + destinations[] and
  // its `amount` is the one charge for every address.
  const serverPricing = true;

  // Multi-address: each address's items (from its allocated slots), rate
  // and destination, as order-calculate prices them
  const multiDestinations = useMemo(() => {
    if (!isMultiAddress) return undefined;
    return toCalculateDestinations(destinations, destShippingRates);
  }, [isMultiAddress, destinations, destShippingRates]);

  // Multi-address: not priced until every item is allocated and every
  // address has its address and a quoted rate (a partial order would be
  // priced, then refused)
  const multiAddressIncomplete = useMemo(() => {
    if (!isMultiAddress || !multiDestinations) return false;
    const allocated = multiDestinations.reduce(
      (sum, d) => sum + d.products.reduce((s, p) => s + p.quantity, 0),
      0,
    );
    const inCart = cart.reduce(
      (sum: number, item: any) => sum + (Number(item.quantity) || 0),
      0,
    );
    return (
      multiDestinations.length === 0 ||
      allocated !== inCart ||
      multiDestinations.some(
        (d) =>
          !d.products.length || !d.shippingRate || !d.destination.country_code,
      )
    );
  }, [isMultiAddress, multiDestinations, cart]);

  // Store credit is used on the payment step only, by signed-in customers, and
  // only when the order is charged in the store's default currency
  const storeCreditUsable = useStoreCreditUsable();
  const useStoreCredit =
    auth?.isAuthenticated && currentStep === 4
      ? storeCreditUsable && applyStoreCredit
      : undefined;

  // What the order is priced on; place-order sends the same fields. The
  // selected currency is sent even when it is display-only: the backend
  // then prices in the default currency and records what the shopper saw.
  const calcInput = useMemo<CalculateInput>(
    () => ({
      currency: selectedCurrency,
      cart,
      shippingRate: isMultiAddress ? null : (selectedShippingRates[0] ?? null),
      destination: isMultiAddress
        ? {}
        : {
            country_code: watchedCountry || undefined,
            state: watchedState || undefined,
            city: watchedCity?.trim() || undefined,
            postal_code: watchedZip?.trim() || undefined,
          },
      coupon: appliedCoupon,
      manualDiscountUsd: Number(manualDiscount) || 0,
      destinations: multiDestinations,
      draftCustomItems,
      useStoreCredit,
    }),
    [
      useStoreCredit,
      selectedCurrency,
      cart,
      isMultiAddress,
      multiDestinations,
      draftCustomItems,
      selectedShippingRates,
      watchedCountry,
      watchedState,
      watchedCity,
      watchedZip,
      appliedCoupon,
      manualDiscount,
    ],
  );

  const addressQuotable =
    !!watchedCountry?.trim() &&
    (!requiresState || !!watchedState?.trim()) &&
    (!hasPostalCodes || !!watchedZip?.trim());
  const shippingRatePending = isMultiAddress
    ? !isCheckoutReady || shippingUpdating || multiAddressIncomplete
    : !isCheckoutReady ||
      shippingUpdating ||
      (addressQuotable && !ratesQuoted) ||
      // Not while the address is still being filled in (e.g. the country was
      // just changed): there is no rate to wait for yet
      (!!watchedShippingMethod &&
        selectedShippingRates.length === 0 &&
        (addressQuotable || currentStep > 2));
  const {
    quote,
    loading: quoteLoading,
    notReadyMessage: quoteNotReadyMessage,
    recalculate,
  } = useOrderCalculate(calcInput, serverPricing && !shippingRatePending);

  const quoteCurrencyMismatch =
    serverPricing && !!quote && quote.chargeCurrency !== chargeCurrency;
  const serverQuote = quoteCurrencyMismatch ? null : quote;

  useEffect(() => {
    if (!serverPricing) return;
    const shown = !quote
      ? null
      : quote.totals.currency === displayCurrency
        ? quote.totals
        : quote.displayTotals?.currency === displayCurrency
          ? quote.displayTotals
          : null;
    dispatch(
      setCartQuote({
        totals: hasOrderItems ? shown : null,
        chargeTotal: hasOrderItems && shown ? quote!.totals.total : null,
        coupon: hasOrderItems ? (quote?.raw.coupon ?? null) : null,
        loading: quoteLoading || shippingRatePending,
      }),
    );
  }, [
    dispatch,
    serverPricing,
    quote,
    displayCurrency,
    hasOrderItems,
    quoteLoading,
    shippingRatePending,
  ]);

  // The balance last quoted: kept if a quote fails, so the checkbox stays
  const [storeCreditBalance, setStoreCreditBalance] = useState<{
    amount: number;
    currency: string;
  } | null>(null);
  useEffect(() => {
    if (!quote) return;
    setStoreCreditBalance({
      amount: quote.storeCreditAvailable,
      currency: quote.chargeCurrency,
    });
  }, [quote]);
  const showStoreCredit =
    storeCreditUsable && (storeCreditBalance?.amount ?? 0) > 0;

  // Has credit, but it doesn't work in the selected currency: say which one
  const storeCreditNotice =
    auth?.isAuthenticated &&
    !storeCreditUsable &&
    quote?.storeCreditAvailable === 0 &&
    quote.storeCreditBalance > 0 &&
    quote.storeCreditCurrency
      ? `Store credit can be used only in ${quote.storeCreditCurrency}`
      : null;

  const chargeTotals = serverPricing
    ? (serverQuote?.totals ?? null)
    : orderTotals.charge;

  const serverDisplayTotals =
    serverQuote?.displayTotals?.currency === displayCurrency
      ? serverQuote.displayTotals
      : null;
  const displayTotals = !serverPricing
    ? orderTotals.display
    : displayCurrency === chargeCurrency
      ? (serverQuote?.totals ?? null)
      : (serverDisplayTotals ?? orderTotals.display);

  // Stock and address checks from order-calculate. A blocking stock warning
  // (more ordered than in stock, backorders off) stops payment; the rest are
  // only shown.
  const stockWarnings = serverQuote?.stockWarnings ?? [];
  // The cart's message until there is a quote
  const cartShippingExpectation = useAppSelector(
    (state: RootState) => state.carts.shippingExpectationMessage,
  );
  const shippingExpectationMessage = serverQuote
    ? serverQuote.shippingExpectationMessage
    : cartShippingExpectation;
  const addressWarnings = serverQuote?.addressWarnings ?? [];
  const stockBlockMessage =
    stockWarnings
      .filter((w) => w.isBlocking)
      .map((w) => w.message)
      .join(" ") || null;

  // Why payment is blocked (rates missing, or the backend total isn't in yet)
  const chargeNotReadyMessage =
    ratesNotReadyMessage ??
    (stockBlockMessage
      ? `${stockBlockMessage} Please change the quantity in your cart.`
      : null) ??
    (quoteCurrencyMismatch
      ? "This currency's payment settings have changed. Please refresh the page to pay."
      : serverPricing
        ? shippingRatePending
          ? "Updating your order total…"
          : quoteNotReadyMessage
        : null);

  // Total before discount
  const totalBeforeDiscount = useMemo(
    () => subtotal + shipping + tax,
    [subtotal, shipping],
  );

  // Final total after discount
  const finalTotal = useMemo(
    () => Math.max(totalBeforeDiscount - discountTotal, 0),
    [totalBeforeDiscount, discountTotal],
  );

  const chargeTotalMinor =
    chargeTotals?.total.minor ?? toChargeMinor(money(finalTotal, baseCurrency));

  // Nothing left to pay: the payment methods are hidden and the order is
  // placed with the store credit alone
  const coveredByStoreCredit =
    currentStep === 4 &&
    !!serverQuote &&
    serverQuote.storeCreditAmount > 0 &&
    chargeTotalMinor === 0;

  const chargeAmount = (
    key: "shipping" | "couponDiscount" | "manualDiscount",
    base: number,
  ) =>
    chargeTotals
      ? toMajor(chargeTotals[key])
      : toChargeMajor(money(base, baseCurrency));
  const chargeShipping = chargeAmount("shipping", shipping);
  const chargeCouponDiscount = chargeAmount(
    "couponDiscount",
    Number(discountAmount) || 0,
  );
  const chargeManualDiscount = chargeAmount(
    "manualDiscount",
    Number(manualDiscount) || 0,
  );

  const toChargeRate = useCallback(
    (rate: any) => {
      if (!rate || typeof rate !== "object") return rate;
      const from = rateCurrency(rate, selectedCurrency);
      if (from === chargeCurrency) return rate;
      return {
        ...rate,
        total_charge: toChargeMajor(ofRate(rate)),
        surcharges: rate.surcharges?.map((s: any) => ({
          ...s,
          amount: toChargeMajor(money(s.amount, from)),
        })),
        currency: chargeCurrency,
      };
    },
    [selectedCurrency, chargeCurrency, toChargeMajor, ofRate],
  );

  // ADD COUPON HANDLERS
  const handleApplyCoupon = async () => {
    const code = promoCode.trim();
    if (!code) {
      setPromoError("Please enter a promo code");
      return;
    }
    setPromoError("");

    try {
      await dispatch(
        applyCoupon({
          couponCode: code,
          total: totalBeforeDiscount,
          cart,

          destination: couponDestinationOf(shippingDetail),
          shippingMethodId:
            getSavedShippingRate(shippingDetail)?.method_id ?? null,
        }),
      ).unwrap();
      await dispatch(fetchMyCouponUsage());
      successMessage("Promo code applied successfully!");
      setPromoCode("");
    } catch (err: any) {
      setPromoError(err || "Failed to apply coupon");
    }
  };

  const handleRemoveCoupon = () => {
    dispatch(removeCoupon());
    setPromoCode("");
    setPromoError("");
    infoMessage("Coupon removed");
  };

  // Memoized handlers
  const confirmDelete = useCallback(() => {
    if (itemToDelete) {
      dispatch(removeFromCart(itemToDelete.id));
      setItemToDelete(null);
    }
    setIsDialogOpen(false);
  }, [itemToDelete, dispatch]);

  const handleIncreaseQty = useCallback(
    (itemId: string | number) => {
      dispatch(increaseQty(itemId));
    },
    [dispatch],
  );

  const handleDecreaseQty = useCallback(
    (itemId: string | number) => {
      dispatch(decreaseQty(itemId));
    },
    [dispatch],
  );

  const handleDeleteClick = useCallback((item: any) => {
    setItemToDelete(item);
    setIsDialogOpen(true);
  }, []);

  const handlePaymentSelection = useCallback(
    (method: CheckoutFormValues["paymentMethod"]) => {
      setValue("paymentMethod", method);
    },
    [setValue],
  );

  useEffect(() => {
    if (paymentMethodsLoading) return;
    const current = getValues("paymentMethod");
    // Google Pay / Apple Pay rows pay through Stripe
    const value = ["google_pay", "apple_pay"].includes(current)
      ? "stripe"
      : current;
    if (value && !paymentOptions.some((o) => o.value === value)) {
      handlePaymentSelection("");
    }
  }, [
    paymentOptions,
    paymentMethodsLoading,
    getValues,
    handlePaymentSelection,
  ]);

  const selectedPaymentOption = paymentOptions.find(
    (o) => o.value === watchedPaymentMethod,
  );

  // The payment method name the order is saved with
  const paymentMethodName = useCallback(
    (value: string) => {
      if (value === STORE_CREDIT_METHOD) return "Store Credit";
      // Stripe: the method picked in the Payment Element
      const stripeType = value === "stripe" ? stripeMethodType : value;
      if (stripeType === "card" || stripeType === "credit_card")
        return "Credit Card (Via Stripe)";
      if (stripeType === "apple_pay") return "Apple Pay";
      if (stripeType === "google_pay") return "Google Pay";
      if (stripeType === "link") return "Link (Via Stripe)";
      if (stripeType === "us_bank_account") return "Bank (Via Stripe)";
      if (value === "stripe") return "Stripe";
      return paymentOptions.find((o) => o.value === value)?.label || value;
    },
    [paymentOptions, stripeMethodType],
  );

  const paymentMethodCodeOf = useCallback(
    (value: string) => {
      if (["stripe", "credit_card", "apple_pay", "google_pay"].includes(value))
        return "stripe";
      return paymentOptions.find((o) => o.value === value)?.methodCode ?? value;
    },
    [paymentOptions],
  );

  // The Payment Element lists the methods Stripe offers for this amount and
  // currency, so keep it on the amount we'll charge
  useEffect(() => {
    if (!cardElements || !chargeCurrency || !(chargeTotalMinor > 0)) return;
    cardElements.update({
      amount: chargeTotalMinor,
      currency: chargeCurrency.toLowerCase(),
    });
  }, [cardElements, chargeTotalMinor, chargeCurrency]);

  const getDeviceType = () => {
    if (typeof window === "undefined") return "New Town Spares (Desktop)";

    const userAgent = navigator.userAgent;

    if (/mobile/i.test(userAgent)) return "New Town Spares (Mobile)";
    if (/tablet/i.test(userAgent)) return "New Town Spares (Tablet)";

    return "New Town Spares (Desktop)";
  };

  const buildOrderPayload = useCallback(
    (data: CheckoutFormValues) => {
      // ✅ Multi address mode
      const priced = buildSingleCalculateRequest(calcInput, {
        id: orderCurrency?.id,
        exchangeRate: orderCurrency?.exchangeRate,
      });
      if (isMultiAddress && destinations.length > 0) {
        return {
          userType: token ? null : "guest",
          deviceType: getDeviceType(),
          ipAddress: ipAddress,
          email: data.email,
          paymentMethodId: data.paymentMethodId ?? "",
          ...(data.checkoutSessionId
            ? { checkoutSessionId: data.checkoutSessionId }
            : {}),
          paymentMethod: paymentMethodName(data.paymentMethod),
          paymentMethodCode: paymentMethodCodeOf(data.paymentMethod),
          discountAmount: chargeCouponDiscount,
          manualDiscount: chargeManualDiscount,
          coupon: priced.coupon,
          shippingCost: chargeShipping,
          comments: data.orderComment || "",
          // Minor units of `currency` — the amount Stripe charged
          amount: chargeTotalMinor,
          ...(calcInput.useStoreCredit === undefined
            ? {}
            : { useStoreCredit: calcInput.useStoreCredit }),
          currency: chargeCurrency,
          selectedCurrency: orderCurrency,
          newsletter: data.newsletter || false,
          orderPlaceCountry: orderPlaceCountry,
          // ✅ Multi destination array
          isMultiAddress: true,
          destinations: destinations.map((dest) => {
            // Per dest allocated products
            const allocatedProducts: Record<string, number> = {};
            dest.allocatedItems?.forEach((slot) => {
              const itemId = slot.split("-")[0];
              allocatedProducts[itemId] = (allocatedProducts[itemId] || 0) + 1;
            });

            // Per dest shipping rate
            const destRates = destShippingRates[dest.id] || [];
            const allRates =
              destRates.length > 0 ? destRates : shippingRates || [];
            const selectedRate = allRates.find(
              (r: any) => r.service_type === dest.selectedShippingMethod,
            );

            return {
              firstName: dest.address?.firstName || "",
              lastName: dest.address?.lastName || "",
              companyName: dest.address?.company || "",
              phone: dest.address?.phone || "",
              addressLine1: dest.address?.address1 || "",
              addressLine2: dest.address?.address2 || "",
              city: dest.address?.city || "",
              state: dest.address?.state || "",
              zip: dest.address?.zip || "",
              country: dest.address?.country || "",
              shippingMethod:
                dest.selectedShippingMethod ||
                shippingDetail?.rate?.method_type,
              // This address's own rate (each address is priced on its own)
              shippingData: toChargeRate(
                selectedRate ||
                  shippingRates.find(
                    (item) => item?.service_type == dest.selectedShippingMethod,
                  ) ||
                  shippingDetail?.rate?.service_type,
              ),
              shippingCost: selectedRate
                ? toChargeMajor(ofRate(selectedRate))
                : 0,
              products: Object.entries(allocatedProducts).map(
                ([productId, quantity]) => ({
                  product_id: Number(productId),
                  quantity,
                }),
              ),
            };
          }),
        };
      }

      // ✅ Single address: the same pricing fields order-calculate got, so
      // the backend can re-price the order and check it against `amount`
      return {
        paymentMethodId: data.paymentMethodId ?? "",
        ...(data.checkoutSessionId
          ? { checkoutSessionId: data.checkoutSessionId }
          : {}),
        userType: token ? null : "guest",
        deviceType: getDeviceType(),
        ipAddress,
        orderPlaceCountry,
        isSaveAddressForShipping: data?.isSaveAddressForShipping,
        isSaveAddressForBilling: data?.isSaveAddressForBilling,
        billingSame: data?.billingSame,
        firstName: data.firstName,
        lastName: data.lastName,
        companyName: data.company || "",
        email: data.email,
        phone: data.phone || "",
        addressLine1: data.address1,
        addressLine2: data.address2 || "",
        city: data.city,
        state: data.state || "",
        zip: data.zip,
        country: data.country,
        paymentMethod: paymentMethodName(data.paymentMethod),
        paymentMethodCode: paymentMethodCodeOf(data.paymentMethod),
        // Minor units of the selected currency — the amount Stripe charged
        amount: chargeTotalMinor,
        ...(calcInput.useStoreCredit === undefined
          ? {}
          : { useStoreCredit: calcInput.useStoreCredit }),
        selectedCurrency: priced.selectedCurrency,
        isMultiAddress: false,
        method_id: priced.method_id,
        service_type: priced.service_type,
        destination: priced.destination,
        coupon: priced.coupon,
        manualDiscount: priced.manualDiscount,
        comments: data.orderComment || "",
        newsletter: data.newsletter || false,
        products: priced.products,
      };
    },
    [
      cart,
      chargeShipping,
      chargeCouponDiscount,
      chargeManualDiscount,
      chargeTotalMinor,
      calcInput,
      toChargeRate,
      toChargeMajor,
      ofRate,
      chargeCurrency,
      orderCurrency,
      isMultiAddress,
      destinations,
      destShippingRates,
      shippingRates,
      discountAmount,
      finalTotal,
      token,
      paymentMethodName,
      paymentMethodCodeOf,
    ],
  );
  // Re-run order-calculate for the placed order, tagged with its id.
  // The order is already placed, so a failure here must not fail checkout.
  const afterOrderPlaced = useCallback(
    async (data: CheckoutFormValues, orderData: any) => {
      const placed = Array.isArray(orderData) ? orderData[0] : orderData;
      const orderId = Number(placed?.orderNumber);
      if (orderId) {
        // The same request the order was priced with (multi-address:
        // isMultiAddress + destinations[]), tagged with the order
        const priced = buildCalculateRequest(calcInput, {
          id: orderCurrency?.id,
          exchangeRate: orderCurrency?.exchangeRate,
        });
        try {
          await axiosInstance.post("web/orders/order-calculate", {
            ...priced,
            orderId,
          });
        } catch (err) {
          console.error("order-calculate after place-order failed", err);
        }
      }

      dispatch(fetchShippingRate());
    },
    [calcInput, orderCurrency, dispatch],
  );

  // `stripe`: the Stripe.js instance that made the PaymentMethod, for a card
  // that asks for 3D Secure (it must be the same key + account)
  const placeOrder = useCallback(
    async (
      data: CheckoutFormValues,
      stripe?: Stripe | Promise<Stripe | null> | null,
    ) => {
      const orderPayload = buildOrderPayload(data);
      // One key per attempt, reused for the 3D Secure resubmission, so a
      // retry never charges or orders twice
      const headers = { "Idempotency-Key": newIdempotencyKey() };
      let orderResponse = await axiosInstance.post(
        "web/orders/place-order",
        orderPayload,
        { headers },
      );

      // 3D Secure: nothing is saved yet. The shopper authenticates with their
      // bank, then the same order is sent again with the PaymentIntent id.
      if (orderResponse.data?.requiresAction) {
        const body = orderResponse.data;
        const clientSecret =
          body.nextAction?.clientSecret ?? body.paymentIntentClientSecret;
        const paymentIntentId =
          body.nextAction?.resubmitWith?.paymentIntentId ??
          body.paymentIntentId;
        const stripeJs = await stripe;
        if (!stripeJs || !clientSecret || !paymentIntentId) {
          throw new Error(
            "Your card needs extra verification that couldn't be started. Please try again.",
          );
        }
        const { error } = await stripeJs.handleCardAction(clientSecret);
        if (error) {
          throw new Error(
            error.message ||
              "Your card couldn't be verified. Please try again or use another card.",
          );
        }
        orderResponse = await axiosInstance.post(
          "web/orders/place-order",
          { ...orderPayload, paymentIntentId },
          { headers },
        );
        if (orderResponse.data?.requiresAction) {
          throw new Error(
            "Your card couldn't be verified. Please try again or use another card.",
          );
        }
      }

      // One order even for several addresses: `[{ orderNumber }]`
      const orderData = ordersOf(orderResponse.data);
      await afterOrderPlaced(data, orderData);
      return orderData;
    },
    [buildOrderPayload, afterOrderPlaced],
  );

  const payViaCheckoutSession = ENV_CONFIG.stripeCheckoutSessions;
  const stripeOption = paymentOptions.find((o) => o.kind === "stripe");

  const storeStripe = storeStripeAccountOf(stripeOption?.stripe);

  const cardMethodsKey = JSON.stringify([
    stripeOption?.stripe?.paymentMethodConfigurationId ?? null,
    !!stripeOption?.stripe?.options.link,
  ]);
  const cardElementsOptions = useMemo(
    () => stripeElementsOptionsFor(stripeOption?.stripe),
    // Rebuilt only when the methods change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cardMethodsKey],
  );
  const stripeConfirmRef = useRef<StripeConfirm | null>(null);
  const watchedEmail = watch("email");
  const stripeSession = useStripeCheckoutSession({
    enabled:
      payViaCheckoutSession &&
      currentStep === 4 &&
      !!stripeOption &&
      hasOrderItems &&
      chargeTotalMinor > 0 &&
      !chargeNotReadyMessage &&
      !shippingUpdating,
    // Placing the order re-reads the saved shipping rate, which would
    // otherwise switch this off and on and make a new session mid-order
    hold: isProcessing,
    sessionKey: [
      chargeTotalMinor,
      chargeCurrency,
      watchedEmail,
      JSON.stringify(stripeOption?.stripe ?? null),
    ].join("|"),
    // The order as place-order will get it, so the backend can keep it with
    // the session (and finish the order from a webhook if the tab closes)
    buildRequest: () => ({
      ...buildOrderPayload({
        ...(getValues() as CheckoutFormValues),
        paymentMethod: "stripe",
      }),
      currency: chargeCurrency,
      stripeCurrency: stripeOption?.stripe?.stripeCurrency ?? null,
    }),
  });

  // Step navigation handlers
  // const handleContinueToShipping = async () => {
  //   const isValid = await trigger(["email", "newsletter"]);
  //   if (isValid) {
  //     setCompletedSteps((prev) => [...new Set([...prev, 1])]);
  //     setCurrentStep(2);
  //   }
  // };
  const handleContinueToShipping = async () => {
    const isValid = await trigger(["email", "newsletter"]);
    if (isValid) {
      const email = getValues("email").trim();
      const newsletter = getValues("newsletter");

      // Guests: save the email as soon as it's entered, so a cart left at
      // this step still gets the abandoned cart email. The newsletter box is
      // the consent the store's "Require Consent" setting checks. Not awaited,
      // and apiFetch, not axios (which shows errors as toasts): a failure must
      // never hold up or disturb checkout.
      if (!auth?.isAuthenticated) {
        apiFetch("web/abandoned-cart/guest-email", {
          method: "POST",
          json: { email, acceptsAbandonedCartEmails: !!newsletter },
        }).catch(() => {});
      }
      // Like BigCommerce: subscribed here, not only once an order is placed.
      // A 422 means the email is subscribed already.
      if (newsletter && subscribedEmailRef.current !== email) {
        apiFetch("web/newsletters", { method: "POST", json: { email } })
          .then((res) => {
            if (res.ok || res.status === HttpStatusEnum.UNPROCESSABLE_ENTITY)
              subscribedEmailRef.current = email;
          })
          .catch(() => {});
      }

      setCompletedSteps((prev) => [...new Set([...prev, 1])]);
      setCurrentStep(2);
    }
  };

  const handleContinueToBilling = async () => {
    // Multi-address: the shipping step checked every address (items,
    // address, rate) before calling this. The single-address fields are
    // unused, and billing can't be "same as shipping" with several
    // addresses, so the billing address is always asked for.
    if (isMultiAddress) {
      setValue("billingSame", false);
      setCompletedSteps((prev) => [
        ...new Set([...prev.filter((s) => s !== 3), 2]),
      ]);
      setCurrentStep(3);
      return;
    }
    // Address first, so a missing field shows its own error
    const isValid = await trigger([
      "firstName",
      "lastName",
      "address1",
      "city",
      "country",
      "state",
      "zip",
      "shippingMethod",
    ]);
    if (!shippingRates || shippingRates?.length === 0) {
      setError("shippingMethod", {
        type: "manual",
        message: "Please select a shipping method",
      });

      return;
    }
    if (isValid) {
      setCompletedSteps((prev) => [...new Set([...prev, 2])]);
      if (watchedBillingSame && !isMultiAddress) {
        setCurrentStep(4);
      } else {
        setCurrentStep(3);
      }
    }
  };

  const handleContinueToPayment = async () => {
    if (!watchedBillingSame) {
      const isValid = await trigger([
        "billingFirstName",
        "billingLastName",
        "billingAddress1",
        "billingCity",
        "billingCountry",
        "billingState",
        "billingZip",
      ]);
      if (isValid) {
        if (isMultiAddress) multiBillingEnteredRef.current = true;
        setCompletedSteps((prev) => [...new Set([...prev, 3])]);
        setCurrentStep(4);
      }
    } else {
      setCurrentStep(4);
    }
  };

  // Edit handlers
  const handleEditCustomer = () => {
    setCurrentStep(1);
  };

  const handleEditShipping = () => {
    setCurrentStep(2);
    // ✅ Rates re-fetch karo current form values se
    const currentCity = getValues("city");
    const currentCountry = getValues("country");
    const currentState = getValues("state");
    const currentZip = getValues("zip");

    if (addressQuotable && hasOrderItems) {
      dispatch(
        fetchShippingRates({
          data: {
            destination: {
              country_code: currentCountry,
              ...(currentState?.trim() && { state: currentState.trim() }),
              ...(currentZip?.trim() && { postal_code: currentZip.trim() }),
              ...(currentCity?.trim() && { city: currentCity.trim() }),
            },
            package: calculatePackage(cart),
          },
        }),
      );
    }
  };

  const handleEditBilling = () => {
    setCurrentStep(3);

    setTimeout(() => {
      setValue("billingSame", false);
    }, 100);
  };

  const handleEditPayment = () => {
    setCurrentStep(4);
  };

  // The order is placed: clear the cart and checkout state, open the order
  const finishOrder = (orderData: any, data: CheckoutFormValues) => {
    skipEmptyCartCheckRef.current = true;
    if (data?.newsletter && subscribedEmailRef.current !== data.email.trim()) {
      dispatch(subscribeNewsletter({ email: data.email.trim() }));
    }

    dispatch(removeShippingRate());
    dispatch(fetchShippingRate());
    dispatch(setLastOrder(orderData));
    dispatch(clearCart());
    dispatch(removeManualDiscount());
    dispatch(removeCoupon());
    dispatch(resetMultiAddress());
    dispatch(resetShippingRates());
    dispatch(setIsMultiAddress(false));
    dispatch(fetchCartList());
    window.location.href = `/checkout/order-information/${orderData?.[0]?.orderNumber}`;
  };

  // --- "Pay securely with Link" at the top of checkout ---
  // Like BigCommerce: guests only, until the payment step. Link collects the
  // email, phone, addresses and shipping rate; the order is then placed the
  // same way as a card order (a PaymentMethod + place-order).
  const toCartRate = useCartRate();
  // The rates last offered in Link's window, as the API returned them
  const linkRatesRef = useRef<any[]>([]);
  // Paid in Link: waiting for the order total to settle on Link's address
  // and rate before placing the order
  const [pendingLinkOrder, setPendingLinkOrder] = useState<{
    paymentMethodId: string;
    serviceType: string;
    expectedMinor: number;
  } | null>(null);
  const linkOrderStartedRef = useRef(false);

  const shippingMinor =
    chargeTotals?.shipping.minor ??
    toChargeMinor(money(shipping, baseCurrency));
  const linkAmountWithoutShipping = Math.max(
    chargeTotalMinor - shippingMinor,
    0,
  );
  // Express buttons at the top: the wallets the store turned on (each still
  // shows only where the browser/device supports it)
  const expressWallets = {
    link: !!stripeOption?.stripe?.options.link,
    googlePay: !!stripeOption?.stripe?.options.googlePay,
    applePay: !!stripeOption?.stripe?.options.applePay,
  };
  const showLinkExpress =
    !!storeStripe &&
    (expressWallets.link ||
      expressWallets.googlePay ||
      expressWallets.applePay) &&
    !auth?.isAuthenticated &&
    currentStep !== 4 &&
    !isMultiAddress &&
    hasOrderItems &&
    linkAmountWithoutShipping > 0;

  const getLinkShippingRates = useCallback(
    async (address: LinkExpressAddress) => {
      const res = await axiosInstance.post("web/checkout/get-shipping-rates", {
        destination: {
          country_code: address.country,
          ...(address.state && { state: address.state }),
          ...(address.postalCode && { postal_code: address.postalCode }),
          ...(address.city && { city: address.city }),
        },
        currency: selectedCurrency || baseCurrency,
      });
      const rates: any[] = res.data?.data?.rates?.rates ?? [];
      linkRatesRef.current = rates;
      return rates.map((rate: any) => ({
        id: String(rate.service_type),
        amount: toChargeMinor(ofRate(rate)),
        displayName: rate.display_name || String(rate.service_type),
      }));
    },
    [selectedCurrency, baseCurrency, toChargeMinor, ofRate],
  );

  const handleLinkPaid = async ({
    paymentMethodId,
    walletType,
    billingDetails,
    shippingAddress,
    shippingRate,
  }: LinkExpressResult) => {
    const rate = linkRatesRef.current.find(
      (r: any) => String(r.service_type) === shippingRate?.id,
    );
    if (!shippingAddress || !billingDetails?.email || !shippingRate || !rate) {
      throw new Error(
        "The wallet didn't send your shipping details. Please try again.",
      );
    }

    const [firstName = "", ...lastNames] = (
      shippingAddress.name ||
      billingDetails.name ||
      ""
    )
      .trim()
      .split(/\s+/);
    const ship = shippingAddress.address;
    const bill = billingDetails.address;
    const opts = { shouldDirty: true };
    setValue("email", billingDetails.email, opts);
    setValue("firstName", firstName, opts);
    setValue("lastName", lastNames.join(" "), opts);
    setValue("phone", billingDetails.phone || "", opts);
    setValue("address1", ship.line1 || "", opts);
    setValue("address2", ship.line2 || "", opts);
    setValue("city", ship.city || "", opts);
    setValue("state", ship.state || "", opts);
    setValue("zip", ship.postal_code || "", opts);
    setValue("country", ship.country || "", opts);
    setValue("shippingMethod", String(rate.service_type), opts);

    const sameBilling =
      !bill ||
      (bill.line1 === ship.line1 &&
        bill.postal_code === ship.postal_code &&
        bill.country === ship.country);
    setValue("billingSame", sameBilling, opts);
    if (!sameBilling) {
      const [billFirst = "", ...billLast] = (billingDetails.name || "")
        .trim()
        .split(/\s+/);
      setValue("billingFirstName", billFirst || firstName, opts);
      setValue(
        "billingLastName",
        billLast.join(" ") || lastNames.join(" "),
        opts,
      );
      setValue("billingPhone", billingDetails.phone || "", opts);
      setValue("billingAddress1", bill.line1 || "", opts);
      setValue("billingAddress2", bill.line2 || "", opts);
      setValue("billingCity", bill.city || "", opts);
      setValue("billingState", bill.state || "", opts);
      setValue("billingZip", bill.postal_code || "", opts);
      setValue("billingCountry", bill.country || "", opts);
    }
    setValue("paymentMethod", "stripe", opts);
    // Saved as "Google Pay", "Apple Pay" or "Link (Via Stripe)"
    setStripeMethodType(walletType || "link");

    // The rate goes on the cart, as when it's picked in the shipping step
    dispatch(setShippingRates(linkRatesRef.current));
    await dispatch(
      addShippingCost({
        country: ship.country,
        city: ship.city,
        state: ship.state,
        zip: ship.postal_code,
        cartId: cart.map((item: any) => item.cartItemId),
        rate: toCartRate(rate),
      } as any),
    ).unwrap();
    dispatch(fetchShippingRate());

    setCompletedSteps([1, 2, 3]);
    setIsProcessing(true);
    linkOrderStartedRef.current = false;
    setPendingLinkOrder({
      paymentMethodId,
      serviceType: String(rate.service_type),
      expectedMinor: linkAmountWithoutShipping + shippingRate.amount,
    });
  };

  // Couldn't place it from Link: the details are filled in, so the shopper
  // checks the total and pays on the payment step
  const fallBackFromLink = (message: string) => {
    setPendingLinkOrder(null);
    setIsProcessing(false);
    setStripeMethodType(null);
    setValue("paymentMethod", "");
    setCurrentStep(4);
    errorMessage(message);
  };

  // Place the Link order once the total matches what Link showed
  useEffect(() => {
    if (!pendingLinkOrder || linkOrderStartedRef.current) return;
    const settled =
      !shippingUpdating &&
      !quoteLoading &&
      !chargeNotReadyMessage &&
      selectedShippingRates[0]?.service_type === pendingLinkOrder.serviceType &&
      chargeTotalMinor === pendingLinkOrder.expectedMinor;
    if (!settled) return;

    linkOrderStartedRef.current = true;
    const data = {
      ...(getValues() as CheckoutFormValues),
      paymentMethod: "stripe",
      paymentMethodId: pendingLinkOrder.paymentMethodId,
    };
    // The Link button's Stripe made the PaymentMethod, so it runs any 3DS
    placeOrder(data, storeStripe?.stripe)
      .then((orderData) => {
        if (!orderData?.[0]?.orderNumber) {
          throw new Error("Unable to identify the placed order.");
        }
        finishOrder(orderData, data);
      })
      .catch((err: any) => {
        if (needsRecalculation(err)) recalculate();
        fallBackFromLink(
          placeOrderErrorMessage(
            err,
            "We couldn't place your order. Please try again.",
          ),
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    pendingLinkOrder,
    shippingUpdating,
    quoteLoading,
    chargeNotReadyMessage,
    selectedShippingRates,
    chargeTotalMinor,
    placeOrder,
  ]);

  // The total never matched Link's (e.g. the backend priced shipping
  // differently): don't charge an amount the shopper didn't see
  useEffect(() => {
    if (!pendingLinkOrder) return;
    const timer = setTimeout(() => {
      if (linkOrderStartedRef.current) return;
      fallBackFromLink(
        "Your order total changed. We've filled in your details from Link; please check the total and pay.",
      );
    }, 15000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLinkOrder]);

  // --- Google Pay / Apple Pay rows on the payment step ---
  // The wallet only pays; everything else comes from the form
  const showPaymentWallets =
    !!storeStripe &&
    currentStep === 4 &&
    !!chargeCurrency &&
    hasOrderItems &&
    chargeTotalMinor > 0;

  // The same checks as "Place order", before the wallet opens
  const canPayWithWallet = () => {
    if (isProcessing) return false;
    const blocked =
      chargeNotReadyMessage ||
      (shippingUpdating || quoteLoading
        ? "Your order total is updating. Please try again in a moment."
        : null);
    if (blocked) errorMessage(blocked);
    return !blocked;
  };

  const handleWalletPaid = async (
    paymentMethodId: string,
    wallet: PaymentWalletType,
  ) => {
    if (!(await trigger())) {
      throw new Error("Please check your details above and try again.");
    }
    setIsProcessing(true);
    try {
      const data = {
        ...(getValues() as CheckoutFormValues),
        // Saved as "Google Pay" / "Apple Pay", method code "stripe"
        paymentMethod: wallet,
        paymentMethodId,
      };
      const orderData = await placeOrder(data, storeStripe?.stripe);
      if (!orderData?.[0]?.orderNumber) {
        throw new Error("Unable to identify the placed order.");
      }
      finishOrder(orderData, data);
    } catch (err) {
      if (needsRecalculation(err)) recalculate();
      setIsProcessing(false);
      throw err;
    }
  };

  const onSubmit = async (formData: CheckoutFormValues) => {
    const data = coveredByStoreCredit
      ? { ...formData, paymentMethod: STORE_CREDIT_METHOD }
      : formData;
    const selectedPaymentMethod = data.paymentMethod || "";
    const paysWithStripe = selectedPaymentMethod === "stripe";

    // Only methods the store currently offers for this currency/country
    if (
      !coveredByStoreCredit &&
      !paymentOptions.some((o) => o.value === selectedPaymentMethod)
    ) {
      errorMessage("Please select an available payment method.");
      return;
    }

    // Amounts would be 0 without the exchange rate
    if (chargeNotReadyMessage) {
      errorMessage(chargeNotReadyMessage);
      return;
    }

    // The total doesn't include shipping until the new quote is in
    if (shippingUpdating) {
      errorMessage(
        "Shipping rates are updating. Please try again in a moment.",
      );
      return;
    }

    setIsProcessing(true);

    // Set once Stripe has taken the payment, so a later failure doesn't
    // send the customer back to pay again
    let paidSessionId: string | null = null;

    try {
      let paymentMethodId: string | null = null;

      if (paysWithStripe && payViaCheckoutSession) {
        const confirm = stripeConfirmRef.current;
        const sessionId = stripeSession.session?.sessionId;
        if (!confirm || !sessionId) {
          errorMessage("Payment service is not ready yet. Please try again.");
          setIsProcessing(false);
          return;
        }

        // Kept for the tab: a redirect-based method comes back to
        // /checkout/complete, which finishes the order with it
        rememberCheckoutSession(sessionId, data.email);
        const billing = billingContactOf(data);
        const result = await confirm({
          email: data.email,
          billingAddress: { name: billing.name, address: billing.address },
        });
        if (!result.ok) {
          errorMessage(result.message);
          setIsProcessing(false);
          return;
        }
        paidSessionId = sessionId;
      } else if (paysWithStripe) {
        // The payment step's Stripe, on the store's account
        const { stripe, elements } = cardStripe;
        if (!stripe || !elements) {
          errorMessage("Payment service is not ready yet. Please try again.");
          setIsProcessing(false);
          return;
        }

        // Validates the fields, and opens the wallet sheet for Google/Apple Pay
        const { error: submitError } = await elements.submit();
        if (submitError) {
          errorMessage(
            submitError.message || "Please check your payment details.",
          );
          setIsProcessing(false);
          return;
        }

        const billing = billingContactOf(data);
        const { error: pmError, paymentMethod } =
          await stripe.createPaymentMethod({
            elements,
            params: {
              billing_details: {
                name: billing.name,
                email: data.email,
                phone: billing.phone,
                address: billing.address,
              },
            },
          });

        if (pmError || !paymentMethod) {
          errorMessage(pmError?.message || "Unable to create payment method.");
          setIsProcessing(false);
          return;
        }

        paymentMethodId = paymentMethod.id;
      }

      const orderData = paidSessionId
        ? // Paid: the backend makes the order from the session (or its
          // webhook already did); waits if Stripe hasn't confirmed yet
          await completeCheckoutSession(paidSessionId, data.email).then(
            async (orders) => {
              await afterOrderPlaced(data, orders);
              return orders;
            },
          )
        : await placeOrder(
            {
              ...data,
              paymentMethodId: paymentMethodId ?? undefined,
            },
            cardStripe.stripe,
          );
      const orderNumber = orderData?.[0]?.orderNumber;
      if (!orderNumber) {
        errorMessage("Unable to identify the placed order.");
        setIsProcessing(false);
        return;
      }
      const orderDetail = orderData?.[0];
      skipEmptyCartCheckRef.current = true;
      finishOrder(orderData, data);
    } catch (err: any) {
      const message = placeOrderErrorMessage(
        err,
        "An error occurred while processing your order.",
      );

      if (paidSessionId) {
        // The card was charged; the backend finishes the order from Stripe's
        // webhook, so paying again would charge twice
        errorMessage(
          `Your payment went through, but we couldn't finish your order (${message}). Please don't pay again; contact us with reference ${paidSessionId}.`,
        );
      } else {
        errorMessage(message);
        if (needsRecalculation(err)) recalculate();
      }
      setIsProcessing(false);
    }
  };

  // watchedBillingSame ke saath useEffect add karo
  useEffect(() => {
    if (isRestoringRef.current) return;
    if (watchedBillingSame && !isMultiAddress) {
      if (!watchedFirstName && !watchedAddress1) return; // Guard

      setValue("billingFirstName", watchedFirstName);
      setValue("billingLastName", watchedLastName);
      setValue("billingCompany", watchedCompany);
      setValue("billingPhone", watchedPhone);
      setValue("billingAddress1", watchedAddress1);
      setValue("billingAddress2", watchedAddress2);
      setValue("billingCity", watchedCity);
      setValue("billingState", watchedState);
      setValue("billingCountry", watchedCountry);
      setValue("billingZip", watchedZip);
      setCompletedSteps((prev) => [...new Set([...prev, 3])]);
    } else if (!watchedBillingSame) {
      if (isRestoringRef.current) return;
      // setValue("billingFirstName", "");
      // setValue("billingLastName", "");
      // setValue("billingCompany", "");
      // setValue("billingPhone", "");
      // setValue("billingAddress1", "");
      // setValue("billingAddress2", "");
      // setValue("billingCity", "");
      // setValue("billingZip", "");
      setCompletedSteps((prev) => prev.filter((s) => s !== 3));
    }
  }, [
    watchedBillingSame,
    watchedState,
    watchedCountry,
    watchedFirstName,
    watchedLastName,
    watchedZip,
    watchedAddress2,
    watchedAddress1,
    watchedCompany,
    watchedPhone,
    watchedCity,
  ]);

  const isRestored = useRef(false); // ✅ NEW
  // The saved form was a multi-address one (restored as destinations)
  const restoredMultiRef = useRef(false);
  // "Billing same as shipping" as it was before "Ship to multiple addresses"
  const singleBillingSameRef = useRef(true);
  const wasMultiRef = useRef(false);
  // The shopper finished the Billing step while on multiple addresses
  const multiBillingEnteredRef = useRef(false);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Last checkout-form payload sent, so unrelated re-renders don't resave it
  const lastSavedFormRef = useRef<string | null>(null);

  // The checkout-form/save payload for the given form values; null while
  // there isn't enough shipping data to be worth saving
  const buildFormPayload = useCallback(
    (values: Partial<CheckoutFormValues>) => {
      const billingFields = {
        billingFirstName: values.billingFirstName || "",
        billingLastName: values.billingLastName || "",
        billingCompany: values.billingCompany || "",
        billingPhone: values.billingPhone || "",
        billingAddress1: values.billingAddress1 || "",
        billingAddress2: values.billingAddress2 || "",
        billingCity: values.billingCity || "",
        billingCountry: values.billingCountry || "",
        billingState: values.billingState || "",
        billingZip: values.billingZip || "",
      };

      // Multi-address: the addresses with their items and chosen rate, so
      // a reload (or another device) gets the same split back. Billing is
      // its own address (never "same as shipping" here).
      if (isMultiAddress) {
        const email = auth?.user?.email || values.email || "";
        const shippingDestinations = destinations
          .filter((d) => d.address)
          .map((d, index) => {
            const qty: Record<string, number> = {};
            d.allocatedItems?.forEach((slot) => {
              const id = slot.split("-")[0];
              qty[id] = (qty[id] || 0) + 1;
            });
            const rate =
              (destShippingRates[d.id] || []).find(
                (r: any) => r.service_type === d.selectedShippingMethod,
              ) ?? null;
            const a = d.address!;
            return {
              // An address the backend already has: update it, not add it
              ...(d.consignmentId != null
                ? { consignmentId: d.consignmentId }
                : {}),
              sequence: index + 1,
              address: {
                firstName: a.firstName || "",
                lastName: a.lastName || "",
                company: a.company || "",
                email,
                phone: a.phone || "",
                address1: a.address1 || "",
                address2: a.address2 || "",
                city: a.city || "",
                state: a.state || "",
                zip: a.zip || "",
                country: a.country || "",
              },
              ...(rate?.method_id != null
                ? { methodId: Number(rate.method_id) }
                : {}),
              // methodId alone can't tell FedEx services apart
              ...(d.selectedShippingMethod
                ? { serviceType: d.selectedShippingMethod }
                : {}),
              ...(rate
                ? {
                    shippingMethod: rate.display_name || rate.displayName || "",
                    // In the charge currency, as place-order sends it
                    shippingCost: toChargeMajor(ofRate(rate)),
                  }
                : {}),
              products: [
                ...Object.entries(qty).map(([productId, quantity]) => {
                  const item: any = cart.find(
                    (c: any) => String(c.id) === productId,
                  );
                  return {
                    isCustom: false,
                    productId: Number(productId),
                    quantity,
                    ...(item?.price != null
                      ? { price: Number(item.price) }
                      : {}),
                  };
                }),
                // Custom items from the saved form, as they came
                ...(d.customProducts ?? []),
              ],
            };
          });
        if (!email || !shippingDestinations.length) return null;
        // Only the destinations: each address lives in its own entry
        return {
          shippingFormData: {
            email,
            isMultiAddress: true,
            orderComment: values.orderComment || "",
            shippingDestinations,
          },
          billingFormData: billingFields,
        };
      }

      // ✅ Shipping guard — pehle check karo
      if (!(values.firstName && values.email && values.address1)) return null;

      const shippingFormData = {
        email: auth?.user?.email || values.email || "",
        firstName: values.firstName || "",
        lastName: values.lastName || "",
        company: values.company || "",
        phone: values.phone || "",
        address1: values.address1 || "",
        address2: values.address2 || "",
        city: values.city || "",
        country: values.country || "",
        state: values.state || "",
        zip: values.zip || "",
        newsletter: values.newsletter || false,
        shippingMethod: values.shippingMethod || "",
        billingSame: values.billingSame || false,
        orderComment: values.orderComment || "",
      };

      // ✅ billingSame true → shipping se copy karo
      // billingSame false → actual billing values use karo (sirf agar filled hain)
      const billingFormData = values.billingSame
        ? {
            billingFirstName: values.firstName || "",
            billingLastName: values.lastName || "",
            billingCompany: values.company || "",
            billingPhone: values.phone || "",
            billingAddress1: values.address1 || "",
            billingAddress2: values.address2 || "",
            billingCity: values.city || "",
            billingCountry: values.country || "",
            billingState: values.state || "",
            billingZip: values.zip || "",
          }
        : billingFields;

      return { shippingFormData, billingFormData };
    },
    [
      auth?.user?.email,
      isMultiAddress,
      destinations,
      destShippingRates,
      cart,
      toChargeMajor,
      ofRate,
    ],
  );
  const cartKey = useMemo(
    () =>
      (cart || [])
        .map((i: any) => `${i.cartItemId ?? i.id}:${i.quantity ?? 1}`)
        .join(","),
    [cart],
  );

  useEffect(() => {
    // Wait for the cart: restoring against the empty initial cart only to
    // restore again when it arrives sent get-checkout-form twice on load
    if (!cartReady) return;
    // The signed-in shopper's details: name/email/phone from the profile,
    // the address from their default saved address (else the first one,
    // else the profile's own address fields)
    const fillFromAccount = async () => {
      const user: any = auth?.user || {};
      const addresses = await (
        customerAddressPromiseRef.current ??
        dispatch(fetchCustomerAddress()).unwrap()
      )
        .then((res: any) => res?.data?.customerAddresses)
        .catch(() => null);
      const list: any[] = Array.isArray(addresses) ? addresses : [];
      // The oldest saved address (createdAt, then id); the Shipping step
      // shows it selected in its address dropdown
      const book = oldestAddressOf(list);
      const address = book
        ? {
            address1: book.addressLine1,
            address2: book.addressLine2,
            city: book.city,
            state: book.state,
            zip: book.zip,
            country: book.country,
          }
        : {
            address1: user.addressLine1,
            address2: user.addressLine2,
            city: user.city,
            state: user.state,
            zip: user.zip,
            country: user.country,
          };
      const values: Partial<Record<keyof CheckoutFormValues, any>> = {
        email: user.email,
        firstName: book?.firstName || user.firstName,
        lastName: book?.lastName || user.lastName,
        company: book?.companyName || user.companyName,
        phone: book?.phoneNumber || user.phone,
        ...address,
      };
      // The account's address replaces the whole address block, empty
      // fields included, so nothing is left over from elsewhere (e.g. the
      // cart page's estimate) to make a mixed address
      (Object.keys(values) as (keyof CheckoutFormValues)[]).forEach((field) => {
        const val = values[field];
        if (field === "email" && !String(val ?? "").trim()) return;
        setValue(field, val == null ? "" : val);
      });
    };
    const restoreData = async () => {
      let filledFromDraft = false;
      try {
        // No saved form must still fall through to the account details
        const result = await dispatch(getCheckoutForm())
          .unwrap()
          .catch(() => null);
        const apiData = result?.data;
        const { shipping: savedShipping, billing: savedBilling } =
          savedFormOf(apiData);

        if (savedShipping) {
          const shipping = savedShipping;
          const billing = savedBilling;

          // The saved form belongs to the shopper, not the cart: its method
          // may be from an earlier cart, or blank (a draft order's quote
          // link). Use the method saved on this cart instead (it is removed
          // whenever the cart's items change).
          // First run: reuse the saved-rate request already in flight from
          // mount. Later runs (cart changed) fetch it fresh, since changing
          // the cart's items removes its saved rate.
          const savedRateRequest =
            savedRatePromiseRef.current ??
            dispatch(fetchShippingRate()).unwrap();
          savedRatePromiseRef.current = null;
          const cartRate = await savedRateRequest
            .then((res: any) => res?.data?.rate ?? null)
            .catch(() => null);
          const savedMethod = cartRate?.service_type
            ? String(cartRate.service_type)
            : "";

          // Saved as multi-address: its addresses, items and rates
          const savedDestinations = destinationsFromSavedForm(shipping, cart);
          // Which saved addresses have the state/ZIP their country needs.
          // Asked before the fields are filled: filling them and marking the
          // form restored must happen together.
          const [shippingRegionOk, billingRegionOk, destinationsRegionOk] =
            hasRestoredRef.current
              ? [false, false, false]
              : await Promise.all([
                  hasRequiredRegion(shipping),
                  hasRequiredRegion({
                    country: billing?.billingCountry,
                    state: billing?.billingState,
                    zip: billing?.billingZip,
                  }),
                  Promise.all(
                    (savedDestinations ?? []).map((d) =>
                      hasRequiredRegion(d.address),
                    ),
                  ).then((all) => all.every(Boolean)),
                ]);

          // No carrier quote here: restoring country/state/zip/city below
          // triggers ShippingStep's debounced quote, which would otherwise
          // send a second identical get-shipping-rates request.
          // ✅ Shipping fields restore
          const shippingFields: (keyof CheckoutFormValues)[] = [
            "email",
            "firstName",
            "lastName",
            "company",
            "phone",
            "address1",
            "address2",
            "city",
            "country",
            "state",
            "zip",
            "newsletter",
            "billingSame",
            "orderComment",
          ];
          shippingFields.forEach((field) => {
            const val = (shipping as any)[field];
            if (!isEmpty(val)) {
              setValue(field, val);
            }
          });
          if (savedMethod) setValue("shippingMethod", savedMethod);
          setValue("isSaveAddressForShipping", false);

          // Saved as multi-address: back to "Ship to multiple addresses"
          // with the saved addresses, items and rates (each address's
          // rates are quoted again when the shipping step opens)
          restoredMultiRef.current = !!savedDestinations;
          if (savedDestinations) {
            dispatch(setDestinations(savedDestinations));
            dispatch(setIsMultiAddress(true));
            setValue("billingSame", false);
            multiBillingEnteredRef.current =
              !!billing?.billingAddress1?.trim?.();
          }

          // ✅ Billing fields restore
          if (billing) {
            const billingFields: (keyof CheckoutFormValues)[] = [
              "billingFirstName",
              "billingLastName",
              "billingCompany",
              "billingPhone",
              "billingAddress1",
              "billingAddress2",
              "billingCity",
              "billingCountry",
              "billingState",
              "billingZip",
            ];
            billingFields.forEach((field) => {
              const val = (billing as any)[field];
              if (!isEmpty(val)) {
                setValue(field, val);
              }
            });
          }

          // ✅ Steps restore — same place mein, data available hai
          if (!hasRestoredRef.current) {
            hasRestoredRef.current = true;

            const customerComplete = !!shipping.email;
            // Multi-address: done when every cart unit is on an address and
            // every address is complete with a method. Its rates are quoted
            // again in the background (useDestinationRates); a method no
            // longer offered sends the shopper back to Shipping.
            const cartUnits = (cart || []).reduce(
              (sum: number, item: any) => sum + (Number(item.quantity) || 0),
              0,
            );
            const multiShippingComplete =
              !!savedDestinations &&
              savedDestinations.reduce(
                (sum, d) => sum + d.allocatedItems.length,
                0,
              ) === cartUnits &&
              destinationsRegionOk &&
              savedDestinations.every(
                (d) =>
                  !!d.selectedShippingMethod &&
                  !!d.address.firstName &&
                  !!d.address.address1 &&
                  !!d.address.city &&
                  !!d.address.country,
              );
            const shippingComplete = restoredMultiRef.current
              ? multiShippingComplete
              : !!shipping.firstName &&
                !!shipping.lastName &&
                !!shipping.address1 &&
                !!shipping.city &&
                shippingRegionOk &&
                !!savedMethod;
            // The done Shipping step lists these (set by its Continue
            // button otherwise)
            if (
              restoredMultiRef.current &&
              shippingComplete &&
              savedDestinations
            )
              dispatch(setCompletedDestinations(savedDestinations));

            const billingComplete =
              !!billing?.billingFirstName &&
              !!billing?.billingLastName &&
              !!billing?.billingAddress1 &&
              !!billing?.billingCity &&
              billingRegionOk;

            // const billingDone =
            //   shipping.billingSame === true ||
            //   shipping.billingSame === "true" ||  // ← string check
            //   billingComplete;

            // (multi-address: billing is never "same as shipping")
            // (restoredMultiRef, not isMultiAddress: the store was only just
            // switched, this render still sees the old value)
            const billingDone =
              (Boolean(shipping?.billingSame) && !restoredMultiRef.current) ||
              billingComplete;

            setCompletedSteps([
              ...(customerComplete ? [1] : []),
              ...(shippingComplete ? [2] : []),
              ...(shippingComplete && billingDone ? [3] : []),
            ]);

            setCurrentStep(
              shippingComplete
                ? billingDone
                  ? 4
                  : 3
                : customerComplete
                  ? 2
                  : 1,
            );
          }
        }

        // Nothing saved for this shopper yet (the cart page saves only the
        // estimate's country/state/zip and method): fill the Shipping step
        // from the signed-in account. Guests get nothing pre-filled.
        const saved = savedShipping;
        const hasSavedDetails = !!(
          String(saved?.firstName ?? "").trim() ||
          String(saved?.address1 ?? "").trim() ||
          (Array.isArray(saved?.shippingDestinations) &&
            saved.shippingDestinations.length > 0)
        );
        if (draftAddress) {
          // A draft with only custom products: its own address fills what the
          // saved form left empty, or everything when nothing is saved. A
          // detected country arriving later must not replace it.
          hasRestoredRef.current = true;
          const draftFields = Object.keys(
            draftAddress,
          ) as (keyof typeof draftAddress)[];
          // Saved for another country: don't mix the two addresses
          const otherAddress =
            hasSavedDetails &&
            !isEmpty(saved?.country) &&
            saved.country !== draftAddress.country;
          draftFields.forEach((field) => {
            if (otherAddress) return;
            if (hasSavedDetails && !isEmpty(saved?.[field])) return;
            setValue(field, draftAddress[field]);
            filledFromDraft = true;
          });
          if (isEmpty(getValues("email")) && auth?.user?.email)
            setValue("email", auth.user.email);
        } else if (!hasSavedDetails && auth?.isAuthenticated) {
          await fillFromAccount();
        }

        // Signed in: the Customer step is the account's email, so it's done
        // (with "Sign out"), like BigCommerce; no CONTINUE click needed
        if (auth?.isAuthenticated && String(getValues("email") ?? "").trim()) {
          setCompletedSteps((prev) => [...new Set([...prev, 1])]);
          setCurrentStep((prev) => (prev === 1 ? 2 : prev));
        }
      } catch (e) {
      } finally {
        // What was just restored is what the server already has: record it
        // as saved, so the autosave doesn't send it straight back. Not what
        // came from the draft: that isn't saved yet, and a reload needs it.
        const restored = buildFormPayload(getValues());
        if (restored && !filledFromDraft)
          lastSavedFormRef.current = JSON.stringify(restored);
        isRestored.current = true;
        setIsCheckoutReady(true);
        setTimeout(() => {
          isRestoringRef.current = false;
        }, 500);
      }
    };

    restoreData();
    // Keyed on the cart's contents, not its array reference: every cart
    // refetch returns a new array and would re-run the whole restore
    // (get-checkout-form + saved shipping rate) for an unchanged cart.
  }, [dispatch, setValue, cartKey, cartReady]);

  // ✅ Save to localStorage on form changes (debounced)
  const watchedValues = watch();

  // Multi-address Shipping step, done and collapsed: shown as address cards
  const multiShippingDone =
    isMultiAddress && currentStep >= 3 && completedSteps.includes(2);

  // Shipping done but its form closed (e.g. a restored multi-address form
  // that opened on Billing): the form isn't there to quote each address's
  // rates, which pricing needs, so quote them here
  useDestinationRates(isCheckoutReady && multiShippingDone);

  // An address whose saved method its new quote doesn't offer (the method is
  // cleared then): back to Shipping to pick again
  const multiMethodMissing =
    multiShippingDone &&
    destinations.some(
      (d) =>
        !!d.address &&
        !destRatesLoading?.[d.id] &&
        !!destShippingRates[d.id] &&
        !d.selectedShippingMethod,
    );
  useEffect(() => {
    if (!multiMethodMissing) return;
    setCompletedSteps((prev) => prev.filter((s) => s !== 2 && s !== 3));
    setCurrentStep(2);
  }, [multiMethodMissing]);

  // Multi-address: billing is never "same as shipping" (there are several
  // shipping addresses), so it must be filled in. Its checkbox is only on
  // the single-address form, so switch it off here. Back on one address it
  // is as the shopper left it (like BigCommerce), unless they entered a
  // billing address meanwhile: that one is kept.
  useEffect(() => {
    if (isMultiAddress) {
      wasMultiRef.current = true;
      if (watchedBillingSame) setValue("billingSame", false);
      return;
    }
    if (wasMultiRef.current) {
      wasMultiRef.current = false;
      const restore =
        singleBillingSameRef.current && !multiBillingEnteredRef.current;
      multiBillingEnteredRef.current = false;
      if (restore) {
        setValue("billingSame", true);
        return;
      }
    }
    // Not while the saved form is being restored
    if (isCheckoutReady) singleBillingSameRef.current = !!watchedBillingSame;
  }, [isMultiAddress, watchedBillingSame, isCheckoutReady, setValue]);

  // Multi-address: never on Payment without a billing address (e.g. a
  // restored "same as shipping"): back to the Billing form
  const multiBillingMissing =
    isMultiAddress &&
    !(
      String(watchedValues.billingFirstName ?? "").trim() &&
      String(watchedValues.billingAddress1 ?? "").trim() &&
      String(watchedValues.billingCity ?? "").trim() &&
      String(watchedValues.billingCountry ?? "").trim()
    );
  useEffect(() => {
    if (!isCheckoutReady || currentStep !== 4 || !multiBillingMissing) return;
    if (!completedSteps.includes(2)) return;
    setCompletedSteps((prev) => prev.filter((s) => s !== 3));
    setCurrentStep(3);
  }, [isCheckoutReady, currentStep, multiBillingMissing, completedSteps]);

  useEffect(() => {
    // ✅ Restore complete hone tak save mat karo
    if (!isRestored.current) return;

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

    saveTimeoutRef.current = setTimeout(() => {
      const payload = buildFormPayload(watchedValues);
      if (!payload) return;

      // watch() is a new object every render, so this effect re-runs on any
      // render (rates, totals, cart). Only save when the form actually changed.
      const serialized = JSON.stringify(payload);
      if (serialized === lastSavedFormRef.current) return;
      lastSavedFormRef.current = serialized;

      dispatch(checkoutFormSave({ data: payload }));
    }, 800);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [
    watchedValues,
    completedSteps,
    currentStep,
    isMultiAddress,
    destinations,
    completedDestinations,
    destShippingRates,
    cart,
  ]);
  const handleShippingAddressSelect = useCallback(
    (selected: any) => {
      setValue("firstName", selected.firstName || "");
      setValue("lastName", selected.lastName || "");
      setValue("company", selected.companyName || "");
      setValue("phone", selected.phone || "");
      setValue("address1", selected.addressLine1 || "");
      setValue("address2", selected.addressLine2 || "");
      setValue("city", selected.city || "");
      setValue("country", selected.country || "");
      setValue("state", selected.state || "");
      setValue("zip", selected.zip || "");
    },
    [setValue],
  );
  const handleBillingAddressSelect = useCallback(
    (selected: any) => {
      setValue("billingFirstName", selected.firstName || "");
      setValue("billingLastName", selected.lastName || "");
      setValue("billingCompany", selected.companyName || "");
      setValue("billingPhone", selected.phone || "");
      setValue("billingAddress1", selected.addressLine1 || "");
      setValue("billingAddress2", selected.addressLine2 || "");
      setValue("billingCity", selected.city || "");
      setValue("billingCountry", selected.country || "");
      setValue("billingState", selected.state || "");
      setValue("billingZip", selected.zip || "");
    },
    [setValue],
  );
  const billingInfoMemo = useMemo(
    () => ({
      firstName: watch("billingFirstName"),
      lastName: watch("billingLastName"),
      address: watch("billingAddress1"),
      city: watch("billingCity"),
      state: watch("billingState"),
      country: watch("billingCountry"),
      zip: watch("billingZip"),
      company: watch("billingCompany"),
      address1: watch("billingAddress1"),
      address2: watch("billingAddress2"),
      phone: watch("billingPhone"),
    }),
    [
      watchedValues.billingFirstName,
      watchedValues.billingLastName,
      watchedValues.billingAddress1,
      watchedValues.billingCity,
      watchedValues.billingState,
      watchedValues.billingCountry,
      watchedValues.billingZip,
      watchedValues.billingCompany,
      watchedValues.billingAddress2,
      watchedValues.billingPhone,
    ],
  );
  const shippingInfoMemo = useMemo(
    () => ({
      firstName: watchedValues.firstName,
      lastName: watchedValues.lastName,
      address: watchedValues.address1,
      address1: watchedValues.address1,
      address2: watchedValues.address2,
      city: watchedValues.city,
      state: watchedValues.state,
      country: watchedValues.country,
      zip: watchedValues.zip,
      company: watchedValues.company,
      phone: watchedValues.phone,
    }),
    [
      watchedValues.firstName,
      watchedValues.lastName,
      watchedValues.address1,
      watchedValues.address2,
      watchedValues.city,
      watchedValues.state,
      watchedValues.country,
      watchedValues.zip,
      watchedValues.company,
      watchedValues.phone,
    ],
  );

  useEffect(() => {
    fetch("/api/get-ip")
      .then((res) => res.json())
      .then((data) => setIpAddress(data.ip));
    getDetectedCountry()
      .then((data) => setOrderPlaceCountry(data?.country_code || ""))
      .catch(() => {});
  }, []);

  useEffect(() => {
    dispatch(fetchMyCouponUsage());
  }, [dispatch]);

  useEffect(() => {
    if (auth?.isAuthenticated) {
      // Shared with the account pre-fill in the saved-form restore
      customerAddressPromiseRef.current = dispatch(
        fetchCustomerAddress(),
      ).unwrap();
    }
  }, [auth?.isAuthenticated]);

  return (
    <div className="min-h-screen py-10md:px-[6%] xl:px-0 2xl:px-0 w-full max-w-[1170px] mx-auto px-4 lg:px-0 ">
      {!showCheckout && <CheckoutSkeleton />}

      {/* Kept mounted while loading so form values and Stripe elements persist */}
      <div className={cn(!showCheckout && "hidden")}>
        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* LEFT SECTION - Multi-step form */}
            <div className="lg:col-span-2 space-y-0">
              {/* Express wallets: Google Pay, Apple Pay, Link (guests, before
                  the payment step) */}
              {showLinkExpress && (
                <LinkExpressCheckout
                  // The store's connected account for this currency: the
                  // payment method must be made there for place-order
                  stripe={storeStripe!.stripe}
                  currency={chargeCurrency}
                  wallets={expressWallets}
                  amountWithoutShipping={linkAmountWithoutShipping}
                  getShippingRates={getLinkShippingRates}
                  onPaid={handleLinkPaid}
                />
              )}
              {(pendingLinkOrder || isProcessing) && <PlacingOrderOverlay />}

              {/* order-calculate's stock checks (address ones: Shipping step) */}
              {stockWarnings.length > 0 && (
                <div
                  role="alert"
                  className="mb-4 rounded-[4px] border border-confirmation bg-card-bg p-4 text-[13px] leading-[19.5px] text-text-secondary"
                >
                  <ul className="list-none m-0 p-0 space-y-1">
                    {stockWarnings.map((w) => (
                      <li
                        key={`stock-${w.productId}`}
                        className={cn(w.isBlocking && "font-semibold")}
                      >
                        {w.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* STEP 1: Customer */}
              <div
                ref={(el) => {
                  stepRefs.current[1] = el;
                }}
                className={cn(
                  "p-6 border-b border-b-border-strong",
                  // Completed step: heading column + summary side by side (desktop)
                  currentStep >= 2 && "md:flex md:items-start md:gap-6",
                )}
              >
                <h2
                  className={cn(
                    "text-[1.92308rem] font-normal mb-4 text-text-primary",
                    currentStep >= 2 &&
                      "mt-0 mb-3 md:my-0 md:w-[136px] md:shrink-0 md:leading-[1.2]",
                  )}
                >
                  Customer
                </h2>
                <CustomerStep
                  register={register}
                  errors={errors}
                  onContinue={handleContinueToShipping}
                  isActive={currentStep === 1}
                  isCompleted={completedSteps.includes(1)}
                  onEdit={handleEditCustomer}
                  emailValue={watch("email")}
                />
              </div>

              {/* STEP 2: Shipping */}
              <div
                ref={(el) => {
                  stepRefs.current[2] = el;
                }}
                className={cn(
                  "p-6 border-b border-b-line-strong",
                  currentStep >= 3 &&
                    (multiShippingDone
                      ? "relative"
                      : "relative md:flex md:items-start md:gap-6"),
                )}
              >
                {multiShippingDone ? (
                  // Multi-address: heading on top, one card per address below
                  <h2 className="text-[20px] font-semibold mb-4 text-text-secondary flex items-center gap-2">
                    Shipping
                    <CheckCircle2
                      className="h-5 w-5 fill-success text-white"
                      aria-hidden
                    />
                  </h2>
                ) : (
                  <h2
                    className={cn(
                      "text-[25px] font-normal mt-6 mb-6 text-text-primary",
                      currentStep >= 3 &&
                        "mt-0 mb-3 md:my-0 md:w-[136px] md:shrink-0 md:leading-[1.2]",
                    )}
                  >
                    Shipping
                  </h2>
                )}
                <ShippingStep
                  register={register}
                  errors={errors}
                  control={control}
                  setValue={setValue}
                  onContinue={handleContinueToBilling}
                  clearErrors={clearErrors}
                  countryList={countryList}
                  stateList={stateList}
                  requiresState={requiresState}
                  hasPostalCodes={hasPostalCodes}
                  rulesReady={rulesReady}
                  cityList={cityList}
                  isActive={currentStep === 2}
                  isCompleted={completedSteps.includes(2)}
                  onEdit={handleEditShipping}
                  onAddressSelect={handleShippingAddressSelect}
                  shippingInfo={shippingInfoMemo}
                  watchedShippingMethod={watchedShippingMethod}
                  shippingError={error}
                  shippingExpectationMessage={shippingExpectationMessage}
                  addressWarnings={addressWarnings}
                />
              </div>

              {/* STEP 3: Billing */}
              <div
                ref={(el) => {
                  stepRefs.current[3] = el;
                }}
                className={cn(
                  "p-6 border-b border-b-border-strong",
                  // Completed step: heading column + summary side by side (desktop)
                  currentStep >= 4 &&
                    "relative md:flex md:items-start md:gap-6",
                )}
              >
                <h2
                  className={cn(
                    "text-[25px] font-normal mb-4 text-text-primary",
                    currentStep >= 4 &&
                      "mt-0 mb-3 md:my-0 md:w-[136px] md:shrink-0 md:leading-[1.2]",
                  )}
                >
                  Billing
                </h2>
                <BillingStep
                  register={register}
                  errors={errors}
                  control={control}
                  setValue={setValue}
                  onContinue={handleContinueToPayment}
                  countryList={countryList}
                  stateList={billingStateList}
                  requiresState={billingRequiresState}
                  hasPostalCodes={billingHasPostalCodes}
                  rulesReady={billingRulesReady}
                  cityList={billingCityList}
                  clearErrors={clearErrors}
                  isActive={currentStep === 3}
                  isCompleted={completedSteps.includes(3)}
                  onEdit={handleEditBilling}
                  onAddressSelect={handleBillingAddressSelect}
                  billingInfo={billingInfoMemo}
                />
              </div>

              {/* STEP 4: Payment */}
              {hasOrderItems && (
                <div
                  ref={(el) => {
                    stepRefs.current[4] = el;
                  }}
                  className="p-6  border-b border-b-border-strong"
                >
                  <h2 className="text-[1.92308rem] font-normal mb-4 text-text-primary">
                    Payment
                  </h2>
                  {/* The card form's own Stripe, on the store's account (a
                      new account remounts just this step) */}
                  <Elements
                    key={`${storeStripe?.key ?? "none"}|${cardMethodsKey}`}
                    stripe={storeStripe?.stripe ?? null}
                    options={cardElementsOptions}
                  >
                    <StripeHandlesBridge onChange={setCardStripe} />
                    <PaymentStep
                      register={register}
                      errors={errors}
                      watchedPaymentMethod={watchedPaymentMethod}
                      handlePaymentSelection={handlePaymentSelection}
                      onStripeMethodChange={setStripeMethodType}
                      isProcessing={isProcessing}
                      stripe={cardStripe.stripe}
                      notReadyMessage={chargeNotReadyMessage}
                      isActive={currentStep === 4}
                      isCompleted={completedSteps.includes(4)}
                      onEdit={handleEditPayment}
                      paymentOptions={paymentOptions}
                      paymentMethodsLoading={paymentMethodsLoading}
                      paymentMethodsError={paymentMethodsError}
                      checkoutSession={
                        payViaCheckoutSession
                          ? {
                              ...stripeSession,
                              confirmRef: stripeConfirmRef,
                              email: (watchedEmail || "").trim(),
                            }
                          : null
                      }
                      wallets={
                        showPaymentWallets
                          ? {
                              stripeKey: storeStripe!.key,
                              stripe: storeStripe!.stripe,
                              amount: chargeTotalMinor,
                              currency: chargeCurrency,
                              email: (watchedEmail || "").trim(),
                              canPay: canPayWithWallet,
                              onPaid: handleWalletPaid,
                              onError: errorMessage,
                            }
                          : null
                      }
                      storeCredit={
                        showStoreCredit && storeCreditBalance
                          ? {
                              // In the store's default currency, as in the
                              // header; never converted
                              available: formatAmount(
                                storeCreditBalance.amount,
                                storeCreditBalance.currency,
                              ),
                              applied: applyStoreCredit,
                              onChange: setApplyStoreCredit,
                            }
                          : null
                      }
                      storeCreditNotice={storeCreditNotice}
                      coveredByStoreCredit={coveredByStoreCredit}
                      paymentMethodLabel={
                        selectedPaymentOption
                          ? paymentMethodName(watchedPaymentMethod)
                          : undefined
                      }
                    />
                  </Elements>
                </div>
              )}
            </div>

            {/* RIGHT SECTION - Order Summary */}
            <CheckoutOrderSummary
              totals={displayTotals}
              shippingUpdating={shippingUpdating || quoteLoading}
              selectedShippingRates={selectedShippingRates}
              cart={cart}
              // Multi-address: the cart's own figures cover all addresses
              stockPositions={
                isMultiAddress ? undefined : serverQuote?.stockPositions
              }
              subtotal={subtotal}
              shipping={shipping}
              tax={tax}
              total={totalBeforeDiscount}
              finalTotal={finalTotal}
              chargeTotal={chargeTotals?.total ?? null}
              discountAmount={discountAmount}
              appliedCoupon={appliedCoupon}
              manualDiscount={manualDiscount}
              discountTotal={discountTotal}
              promoCode={promoCode}
              setPromoCode={(code) => {
                setPromoCode(code);
                setPromoError("");
              }}
              promoError={promoError}
              onApplyCoupon={handleApplyCoupon}
              onRemoveCoupon={handleRemoveCoupon}
            />
          </div>
        </form>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Delete Item</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove{" "}
              <strong>{itemToDelete?.name}</strong> from your cart? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setIsDialogOpen(false)}
              className="p-4! text-lg!"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              className="p-4! text-lg!"
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Stripe is loaded where it's used, on the store's account: the payment step
// and the Link button each have their own provider
const CheckoutComponent = () => <CheckoutForm />;

export default CheckoutComponent;
