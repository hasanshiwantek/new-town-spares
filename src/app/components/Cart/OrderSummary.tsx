"use client";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  draftCustomItemsBaseTotal,
  draftCustomItemsCount,
  useDraftCustomItems,
} from "@/hooks/useDraftCustomItems";
import {
  useBaseCurrency,
  useCartRate,
  useFormatRate,
  useMoney,
  useOrderTotals,
  type OrderTotals,
} from "@/hooks/useFormatPrice";
import { useCartQuote } from "@/hooks/useCartQuote";
import { fieldErrorId, fieldErrorProps } from "@/lib/fieldError";
import { useCouponLabel } from "@/hooks/useCouponLabel";
import { Exact, formatShown, Money } from "@/lib/money";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import {
  PURCHASING_DISABLED_MESSAGE,
  useAllowPurchasing,
} from "@/hooks/useAllowPurchasing";
import {
  applyCoupon,
  fetchMyCouponUsage,
  removeCoupon,
} from "@/redux/slices/couponSlice";
import {
  addShippingCost,
  checkoutFormSave,
  fetchShippingRate,
  fetchShippingRates,
  getCheckoutForm,
  removeShippingRate,
  resetShippingRates,
  couponDestinationOf,
  savedFormOf,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import { errorMessage, infoMessage, successMessage } from "@/utils/message";
import {
  useShippingCountries,
  useShippingStates,
} from "@/hooks/useShippingLocations";
import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  calculatePackage,
  getSavedShippingRate,
} from "../CheckoutComponent/Shippingstep";
import ChargeCurrencyNote from "../productprice/ChargeCurrencyNote";
import ProductPrice from "../productprice/ProductPrice";
import { getDetectedCountry } from "@/lib/detectCountry";

const OrderSummary = () => {
  const dispatch = useAppDispatch();
  const formatRate = useFormatRate();
  const toCartRate = useCartRate();
  const { toBase: moneyToUsd, ofRate } = useMoney();
  const selectedCurrency = useAppSelector(
    (state: RootState) => state.currency.selectedCurrency,
  );
  const router = useRouter();
  const { allowed: canPurchase } = useAllowPurchasing();
  const cart = useAppSelector((state: RootState) => state.carts?.items);
  const {
    appliedCoupon,
    discountAmount,
    manualDiscount,
    loading: couponLoading,
  } = useAppSelector((state: RootState) => state.coupon);
  const discountTotal = Number(discountAmount) + Number(manualDiscount);

  const [showCoupon, setShowCoupon] = useState(false);
  const [showShipping, setShowShipping] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  // Why the code was refused, shown under the field
  const [couponError, setCouponError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingDetectCountry, setLoadingDetectCountry] = useState(false);
  const [fedexShow, setFedexShow] = useState(false);
  const [selectedShippingMethod, setSelectedShippingMethod] = useState("");
  const shippingCostLoading = useAppSelector(
    (state: RootState) => state.shippingZone?.loading,
  );
  const { shippingDetail, saveDetail } = useAppSelector(
    (state: any) => state.shippingZone,
  );
  const { shippingRates, ratesLoader, error } = useAppSelector(
    (state) => state.shippingZone,
  );
  const cartItems = useAppSelector((state: RootState) => state?.carts?.items);
  // When backordered items ship (cart/list); null when nothing is backordered
  const shippingExpectationMessage = useAppSelector(
    (state: RootState) => state.carts.shippingExpectationMessage,
  );
  const [shippingData, setShippingData] = useState({
    country: "",
    state: "",
    city: "",
    zip: "",
  });
  // Only the countries/states the store ships to, from the shipping API
  const { countries: countryList, loading: countriesLoading } =
    useShippingCountries();
  const { states: stateList, loading: statesLoading } = useShippingStates(
    shippingData.country,
  );

  // A draft's custom products count in the subtotal and item count too
  const draftCustomItems = useDraftCustomItems();
  const baseCurrency = useBaseCurrency();
  const subtotal = useMemo(() => {
    return (
      cart.reduce((sum, item) => sum + item.price * item.quantity, 0) +
      draftCustomItemsBaseTotal(draftCustomItems, baseCurrency)
    );
  }, [cart, draftCustomItems, baseCurrency]);

  // The rate saved on the cart (from the shipping API, fixed and free
  // shipping included); it carries its own currency
  const savedShippingRate = getSavedShippingRate(shippingDetail);
  const selectedShippingRates = useMemo(
    () => (savedShippingRate ? [savedShippingRate] : []),
    [savedShippingRate],
  );
  // Shipping in the store default currency — only for the coupon check,
  // which works in it
  const shipping = useMemo(
    () => selectedShippingRates.reduce((s, r) => s + moneyToUsd(ofRate(r)), 0),
    [selectedShippingRates, moneyToUsd, ofRate],
  );

  const totalItems =
    cart?.reduce((sum, i) => sum + (i?.quantity || 0), 0) +
    draftCustomItemsCount(draftCustomItems);
  // Total before discount
  const totalBeforeDiscount = subtotal + shipping;
  const shippingCost = Number(savedShippingRate?.total_charge) || 0;
  // Final total after discount
  const finalTotal = Math.max(totalBeforeDiscount - discountTotal, 0);

  // Summary in the display currency, in whole minor units: every line and
  // the grand total add up exactly (null while exchange rates load). Shown
  // only until the backend's quote below first arrives.
  const { display: localTotals } = useOrderTotals({
    cart,
    manualDiscountUsd: Number(manualDiscount) || 0,
    couponDiscountUsd: Number(discountAmount) || 0,
    shippingRates: selectedShippingRates,
  });

  // The cart priced by the backend (<CartQuoteSync />), the same quote the
  // header cart and sidebars show, so the grand total matches everywhere and
  // is the total checkout will charge
  const {
    totals: quoteTotals,
    chargeTotal: quoteChargeTotal,
    loading: quoteLoading,
  } = useCartQuote();
  const totals = quoteTotals ?? localTotals;
  const handlingFee =
    Number(quoteTotals?.exact?.handling?.amount) > 0
      ? quoteTotals?.exact?.handling
      : null;
  const couponLabel = useCouponLabel();
  // Currency switched: the saved carrier rate was quoted in the previous
  // currency. Re-quote it for the saved address and save the same method at
  // its new price (or clear it if that method isn't offered any more).
  const [requoting, setRequoting] = useState(false);
  const quotedCurrencyRef = useRef(selectedCurrency);
  useEffect(() => {
    if (quotedCurrencyRef.current === selectedCurrency) return;
    quotedCurrencyRef.current = selectedCurrency;
    const saved = savedShippingRate;
    if (!saved || !shippingDetail?.country) return;

    const requote = async () => {
      setRequoting(true);
      try {
        const res: any = await dispatch(
          fetchShippingRates({
            data: {
              destination: {
                country_code: shippingDetail.country,
                state: shippingDetail.state || "",
                postal_code: shippingDetail.zip || "",
                ...(shippingDetail.city && { city: shippingDetail.city }),
              },
            },
          }),
        ).unwrap();
        const rates: any[] = res?.data?.rates?.rates || [];
        const match = rates.find((r) => r.service_type === saved.service_type);
        if (match) {
          const payload: any = {
            country: shippingDetail.country,
            city: shippingDetail.city,
            state: shippingDetail.state,
            zip: shippingDetail.zip,
            cartId: cartItems.map((item) => item?.cartItemId),
            rate: toCartRate(match),
          };
          await dispatch(addShippingCost(payload)).unwrap();
        } else {
          await dispatch(removeShippingRate()).unwrap();
        }
      } catch {
        // Couldn't re-quote: drop the stale rate so it isn't misread
        await dispatch(removeShippingRate()).catch(() => {});
      } finally {
        await dispatch(fetchShippingRate());
        setRequoting(false);
      }
    };
    requote();
  }, [selectedCurrency]);

  const amount = (pick: (t: OrderTotals) => Money | Exact, usd: number) =>
    totals ? (
      formatShown(pick(totals))
    ) : (
      <ProductPrice price={usd} inline={true} />
    );
  const handleShippingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const pkg = calculatePackage(cart);
    const { city, zip, country, ...restShippingData } = shippingData;

    dispatch(resetShippingRates());
    dispatch(
      fetchShippingRates({
        data: {
          destination: {
            ...restShippingData,
            country_code: country?.trim(),
            postal_code: zip?.trim(),
            ...(city?.trim() && { city: city.trim() }),
          },
          package: pkg,
        },
      }),
    )
      .unwrap()
      .finally(() => {
        setLoading(false);
        setFedexShow(true);
      });
  };

  const toggleCoupon = () => {
    setShowCoupon((prev) => !prev);
    setCouponCode("");
    setCouponError("");
  };

  const handleCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (couponLoading) return;
    const code = couponCode.trim();
    if (!code) {
      setCouponError("Please enter a coupon code");
      return;
    }
    setCouponError("");

    try {
      await dispatch(
        applyCoupon({
          couponCode: code,
          total: totalBeforeDiscount,
          cart,
          // Only the shipping saved on the cart, like BigCommerce: what is
          // typed in the estimator but not saved doesn't count
          destination: couponDestinationOf(shippingDetail),
          shippingMethodId: savedShippingRate?.method_id ?? null,
        }),
      ).unwrap();
      await dispatch(fetchMyCouponUsage());
      successMessage("Coupon applied successfully!");
      setCouponCode("");
      setShowCoupon(false); // Close coupon form after success
    } catch (err: any) {
      setCouponError(err || "Failed to apply coupon");
    }
  };

  const handleRemoveCoupon = () => {
    dispatch(removeCoupon());
    setCouponCode("");
    infoMessage("Coupon removed");
  };

  const handleProceedToCheckout = useCallback(() => {
    if (!cart.length && !draftCustomItems.length) {
      errorMessage("Please add something");
      return;
    }
    router.push("/checkout");
  }, [cart.length, draftCustomItems.length, router]);

  useEffect(() => {
    // if (shippingDetail?.country) return; // already hai, mat karo

    const detectCountry = async () => {
      setLoadingDetectCountry(true);
      try {
        const data = await getDetectedCountry();
        if (data.country_code) {
          setShowShipping(false);
          // dispatch(fetchShippingRate({}))
          // Only a default: never over a pre-filled address
          setShippingData((prev) =>
            prev.country ? prev : { ...prev, country: data.country_code },
          );
        }
      } catch {
        setShippingData((prev) =>
          prev.country ? prev : { ...prev, country: "US" },
        );
      } finally {
        setLoadingDetectCountry(false);
      }
    };
    // A draft with only custom products has a saved rate too
    if (cart?.length > 0 || draftCustomItems.length > 0) {
      const getShippingRates = async () => {
        try {
          await dispatch(fetchShippingRate()).unwrap();
        } catch (err) {
          detectCountry();
        }
      };
      getShippingRates();
    }
  }, [cart]);

  useEffect(() => {
    if (shippingDetail?.country) {
      setShippingData({
        country: shippingDetail.country,
        city: shippingDetail.city,
        state: shippingDetail.state,
        zip: shippingDetail.zip,
      });
    }
  }, [shippingDetail]);

  // No shipping saved on the cart yet: pre-fill the estimator from the saved
  // checkout form (web/checkout-form/get) only — never from the shopper's
  // address list or profile. Nothing saved: just the detected country.
  const shippingDetailRef = useRef(shippingDetail);
  shippingDetailRef.current = shippingDetail;
  const showShippingRef = useRef(showShipping);
  showShippingRef.current = showShipping;
  useEffect(() => {
    let cancelled = false;
    const prefill = async () => {
      const saved = await dispatch(getCheckoutForm())
        .unwrap()
        .then((res: any) => savedFormOf(res?.data).shipping)
        .catch(() => null);
      // The cart's own saved estimate wins; and don't overwrite what the
      // shopper is typing
      if (
        cancelled ||
        !saved?.country ||
        shippingDetailRef.current?.country ||
        showShippingRef.current
      )
        return;
      setShippingData({
        country: saved.country || "",
        state: saved.state || "",
        city: saved.city || "",
        zip: saved.zip || "",
      });
    };
    prefill();
    dispatch(fetchMyCouponUsage());
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="bg-card-bg shadow-[0_0_1px_0_var(--overlay)] 2xl:w-full">
      <div className="p-[21px]">
        <div className="flex justify-between items-center py-[14px] border-b border-line">
          <span className="text-[14px] font-bold text-text-secondary">
            Total Items:
          </span>
          <span className="text-[14px] text-text-secondary">{totalItems}</span>
        </div>

        <div className="flex justify-between items-center py-[14px] border-b border-line">
          <span className="text-[14px] font-bold text-text-secondary">
            Subtotal:
          </span>
          <span className="text-[14px] text-text-secondary">
            {amount((t) => t.exact.subtotal, subtotal)}
          </span>
        </div>

        <div className="flex justify-between items-center py-[14px]">
          <span className="text-[14px] font-bold text-text-secondary">
            Shipping:
          </span>
          {shippingCostLoading || loadingDetectCountry || requoting ? (
            <span
              className={
                showShipping
                  ? " text-[14px] inline-block cursor-pointer italic "
                  : " text-[14px]   inline-block "
              }
            >
              <div className="h-6 w-6 rounded-full border-[3px] border-gray-300 border-t-orange-500 animate-spin" />
            </span>
          ) : savedShippingRate ? (
            <button
              // className="text-[14px] text-text-secondary underline hover:text-brand-orange transition-colors"
              className="text-[14px] text-orange-500 border-b border-orange-500 inline-block cursor-pointer"
              onClick={() => setShowShipping(!showShipping)}
            >
              {!showShipping
                ? // Free shipping (from the shipping API) is a 0 rate
                  !shippingCost
                  ? "Free"
                  : // The backend's priced shipping, in the currency shown;
                    // the quote's shipping prices the saved rate correctly
                    quoteTotals
                    ? formatShown(quoteTotals.exact.shipping)
                    : formatRate(savedShippingRate)
                : ""}
            </button>
          ) : (
            <button
              className={
                showShipping
                  ? " text-[14px]  border-b hover:border-orange-500 border-gray-500 inline-block cursor-pointer italic hover:text-orange-500"
                  : "hover:border-orange-500 hover:text-orange-500 relative tap-area text-[14px] border-b border-gray-500 inline-block cursor-pointer"
              }
              onClick={() => setShowShipping(!showShipping)}
            >
              {showShipping ? "Cancel" : "Add Info"}
            </button>
          )}
        </div>
        {shippingExpectationMessage && (
          <p className="pb-[14px] text-[13px] leading-[19.5px] text-text-subtle">
            {shippingExpectationMessage}
          </p>
        )}
        {showShipping && (
          <form
            onSubmit={handleShippingSubmit}
            className="flex flex-col gap-3 mt-4"
          >
            {/* Country */}
            <div className="flex flex-col justify-between gap-4">
              <label htmlFor="estimate-country" className="w-full text-[14px]">Country</label>

              <Select
                value={shippingData.country}
                onValueChange={(value) => {
                  // The old state belongs to the previous country
                  // (e.g. "CA" must not carry over to United Kingdom)
                  setShippingData({
                    ...shippingData,
                    country: value,
                    state: "",
                  });
                }}
              >
                <SelectTrigger
                  id="estimate-country"
                  className="w-full outline-none max-w-none  !h-[var(--select-height,32px)] "
                  disabled={countriesLoading}
                >
                  <SelectValue
                    placeholder={
                      countriesLoading ? "Loading..." : "Choose a Country"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {countryList.map((country) => (
                    <SelectItem key={country.code} value={country.code}>
                      {country.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* State */}
            <div className="flex flex-col gap-4">
              <label htmlFor="estimate-state" className="w-full text-[14px]">State/Province</label>
              {statesLoading || stateList.length > 0 ? (
                <Select
                  value={shippingData.state}
                  onValueChange={(value) =>
                    setShippingData({ ...shippingData, state: value })
                  }
                >
                  <SelectTrigger
                    id="estimate-state"
                    className="w-full  max-w-none outline-none !h-[var(--select-height,32px)]  "
                    disabled={statesLoading}
                  >
                    <SelectValue
                      placeholder={
                        statesLoading ? "Loading..." : "State/Province"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {stateList.map((state) => (
                      <SelectItem key={state.code} value={state.code}>
                        {state.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="estimate-state"
                  className="w-full !h-[30px]  max-w-none"
                  value={shippingData.state || ""}
                  onChange={(e) =>
                    setShippingData({ ...shippingData, state: e.target.value })
                  }
                />
              )}
            </div>

            {/* City */}
            <div className="flex flex-col gap-4">
              <label htmlFor="estimate-city" className="w-full text-[14px]">Suburb/City</label>
              <Input
                id="estimate-city"
                value={shippingData.city}
                className="w-full !h-[30px]  max-w-none"
                onChange={(e) =>
                  setShippingData({ ...shippingData, city: e.target.value })
                }
              />
            </div>

            {/* Zip */}
            <div className="flex flex-col gap-4">
              <label htmlFor="estimate-zip" className="w-full text-[14px]">Zip/Postcode</label>
              <Input
                id="estimate-zip"
                className="w-full !h-[30px] max-w-none"
                value={shippingData.zip}
                onChange={(e) =>
                  setShippingData({ ...shippingData, zip: e.target.value })
                }
              />
            </div>
            {error && <p className="text-[12px] text-red-500 mb-3">{error}</p>}
            {/* Submit */}
            <div className="flex justify-end mb-[25px]">
              <button
                type="submit"
                disabled={loading}
                className="w-full text-white bg-primary-color !h-[42px] font-medium rounded-md px-4 py-[6px] text-xl transition-all my-1 duration-200 cursor-pointer !text-[13px]"
                // className="w-full md:w-[65%] p-2 border-b border-black  bg-[#D42020] text-white text-[14px] font-bold"
              >
                {loading ? "Loading..." : "Estimate Shipping"}
              </button>
            </div>

            {shippingRates?.length > 0 && fedexShow && (
              <div>
                {ratesLoader
                  ? Array.from({ length: 2 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-3 border rounded p-4 animate-pulse"
                      >
                        <div className="w-4 h-4 mt-1 bg-gray-200 rounded-full flex-shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 bg-gray-200 rounded w-3/4" />
                          <div className="h-5 bg-gray-200 rounded w-16" />
                        </div>
                      </div>
                    ))
                  : shippingRates?.map((rate, i) => {
                      return (
                        <label
                          key={`${rate.method_id}-${rate.service_type}`}
                          className={`flex items-start gap-3  p-4 transition-colors cursor-pointer ${selectedShippingMethod === rate.service_type ? "" : ""}`}
                        >
                          <input
                            type="radio"
                            name="shippingMethod"
                            value={rate.service_type}
                            checked={
                              selectedShippingMethod === rate.service_type
                            }
                            onChange={(e) =>
                              setSelectedShippingMethod(e.target.value)
                            }
                            className="mt-1"
                          />
                          <div className="min-w-0 flex-1 flex items-center justify-between gap-3 text-text-primary text-[14px] ">
                            <div className="flex items-center gap-2 font-normal">
                              {rate.is_fedex && <span>FedEx</span>}
                              <span className="">
                                {rate.is_fedex
                                  ? `(${rate.service_name})`
                                  : rate.display_name}
                              </span>
                            </div>
                            <div className=" font-bold flex-shrink-0">
                              {rate.total_charge === 0
                                ? "Free"
                                : formatRate(rate)}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                <div className="flex justify-end mt-1.5 mb-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!selectedShippingMethod) {
                        errorMessage("Please select a shipping method");
                        return;
                      }
                      const selectedRate = shippingRates?.find(
                        (rate: any) =>
                          rate.service_type === selectedShippingMethod,
                      );
                      const shippingPayload: any = {
                        country: shippingData.country,
                        city: shippingData.city,
                        state: shippingData.state,
                        zip: shippingData.zip,
                        cartId: cartItems.map((item) => item.cartItemId),
                        rate: toCartRate(selectedRate),
                      };
                      await dispatch(addShippingCost(shippingPayload))
                        .unwrap()
                        .then(async () => {
                          const updatedShippingFormData = {
                            ...(savedFormOf(saveDetail).shipping || {}),
                            country: shippingData?.country,
                            city: shippingData?.city,
                            state: shippingData?.state || null,
                            zip: shippingData?.zip,
                            shippingMethod: selectedShippingMethod,
                          };

                          await dispatch(
                            checkoutFormSave({
                              data: {
                                shippingFormData: updatedShippingFormData,
                                billingFormData:
                                  savedFormOf(saveDetail).billing || {},
                              },
                            }),
                          );
                          window.location.reload();
                        });
                    }}
                    disabled={shippingCostLoading}
                    className="w-full md:w-[68%] text-[18px] btn-primary"
                    // className="w-full md:w-[65%] p-2 border-b border-black  bg-danger text-white text-[14px] font-bold"
                  >
                    {shippingCostLoading
                      ? "Loading..."
                      : "Update Shipping Cost"}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
        {/* The rate's handling fee, shown as-is (display only) */}
        {handlingFee &&
          !showShipping &&
          !(shippingCostLoading || loadingDetectCountry || requoting) && (
            <>
              <hr />
              <div className="flex justify-between items-center py-[14px]">
                <span className="text-[14px] font-bold text-text-secondary">
                  Handling Fee:
                </span>
                <span className="text-[14px] text-text-secondary">
                  {formatShown(handlingFee)}
                </span>
              </div>
            </>
          )}
        <hr />

        {manualDiscount > 0 && (
          <>
            {/* Manual Discount */}
            <div className="flex justify-between py-[14px]">
              <span className="text-[14px] font-bold text-text-label">
                Manual Discount:
              </span>
              <span className="text-[14px] font-medium">
                -{amount((t) => t.exact.manualDiscount, manualDiscount)}
              </span>
            </div>
          </>
        )}

        <hr />

        <div className="flex justify-between items-center py-[14px]">
          <span className="text-[14px] font-bold text-text-secondary">
            {appliedCoupon
              ? couponLabel(appliedCoupon?.couponCode)
              : "Coupon Code:"}
          </span>
          {/* If coupon already applied, show it here */}
          {appliedCoupon ? (
            <span className="text-[14px] font-medium">
              {/* A free-shipping coupon is worth nothing until shipping is
                  priced: "Applied", not "-PKR0.000000" */}
              {(totals
                ? totals.exact.couponDiscount.amount
                : Number(discountAmount) || 0) > 0 ? (
                <>-{amount((t) => t.exact.couponDiscount, discountAmount)}</>
              ) : (
                "Applied"
              )}
            </span>
          ) : (
            <button
              type="button"
              aria-expanded={showCoupon}
              aria-controls="cartCouponForm"
              className="relative tap-area text-[14px] border-b border-gray-500 inline-block cursor-pointer hover:border-confirmation hover:text-confirmation"
              onClick={toggleCoupon}
            >
              {showCoupon ? "Cancel" : "Add Coupon"}
            </button>
          )}
        </div>
        {/* Show applied coupon details */}
        {appliedCoupon && (
          <div className="flex  items-center rounded">
            <button
              type="button"
              aria-label={`Remove coupon ${appliedCoupon.couponCode}`}
              onClick={handleRemoveCoupon}
              className=" text-[14px] underline text-red-600 hover:text-red-700"
            >
              Remove
            </button>
          </div>
        )}
        {/* Coupon input - only show if no coupon applied */}
        {showCoupon && !appliedCoupon && (
          <form
            id="cartCouponForm"
            onSubmit={handleCouponSubmit}
            className="flex flex-col md:flex-row md:flex-wrap my-2"
          >
            <label htmlFor="cartCouponCode" className="sr-only">
              Coupon code
            </label>
            <Input
              id="cartCouponCode"
              {...fieldErrorProps("cartCouponCode", couponError)}
              type="text"
              autoFocus
              autoComplete="off"
              placeholder="Enter your coupon code"
              value={couponCode}
              onChange={(e) => {
                setCouponCode(e.target.value);
                setCouponError("");
              }}
              // Not disabled: that would drop the keyboard focus
              readOnly={couponLoading}
              className="flex-1 h-10 border border-gray-300 text-[14px] text-text-secondary rounded-none rounded-l!"
            />
            <button
              type="submit"
              disabled={couponLoading}
              className="font-button text-[14px] text-text-on-brand bg-confirmation-soft border border-confirmation-soft px-[11px] rounded-r h-10 shrink-0 disabled:opacity-60"
            >
              {couponLoading ? "..." : "Apply"}
            </button>
            {couponError && (
              <p
                id={fieldErrorId("cartCouponCode")}
                role="alert"
                className="mt-1 w-full text-[13px] text-red-500"
              >
                {couponError}
              </p>
            )}
          </form>
        )}

        <hr />
        {/* {discountAmount > 0 && (
          <div className="flex justify-between items-center py-2">
            <span className="text-[14px] text-text-secondary">Discount:</span>
            <span className="text-[14px] text-text-secondary font-semibold">
              -${discountAmount.toFixed(2)}
            </span>
          </div>
        )} */}

        <div className="flex justify-between items-center py-[14px]">
          <span className="text-[14px] font-bold text-text-secondary">
            Grand total:
          </span>
          <span className="text-[25px] leading-none text-text-secondary font-bold">
            {requoting || shippingCostLoading || quoteLoading ? (
              // Shipping is being re-quoted or the backend is re-pricing the
              // cart: total isn't final yet
              <span
                role="status"
                aria-label="Updating total"
                className="inline-block h-6 w-6 align-middle rounded-full border-[3px] border-gray-300 border-t-orange-500 animate-spin"
              />
            ) : (
              amount((t) => t.exact.total, finalTotal)
            )}
          </span>
        </div>
        <ChargeCurrencyNote
          chargeTotal={quoteLoading || requoting ? null : quoteChargeTotal}
        />

        {canPurchase ? (
          <button
            type="button"
            disabled={shippingCostLoading || loadingDetectCountry || requoting}
            onClick={handleProceedToCheckout}
            className="font-button w-full h-[44px] bg-confirmation hover:bg-confirmation-hover-dark text-[14px] font-light text-text-on-brand rounded-[4px] mt-2 transition"
          >
            Check out
          </button>
        ) : (
          <p className="mt-2 text-center text-[14px] text-text-secondary">
            {PURCHASING_DISABLED_MESSAGE}.
          </p>
        )}

        {/* <p className="text-center text-[14px] text-text-secondary py-6">
          -- or use --
        </p>

        <button className="mx-auto w-[90px] bg-black hover:bg-gray-900 !text-white py-2.5 rounded-lg flex items-center justify-center transition">
          <img
            src="/checkouticon/googlepay.png"
            alt="Google Pay"
            className="w-16 h-8 object-contain"
          />
        </button> */}
      </div>
    </div>
  );
};

export default OrderSummary;
