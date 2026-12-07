"use client";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { countriesWithoutPostalCode } from "@/const/country-level";
import {
  PRODUCT_SHIPPING_TYPES,
  useCartRate,
  useFormatRate,
} from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { getBaseCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  setCompletedDestinations,
  setIsMultiAddress,
} from "@/redux/slices/multiAddressSlice";
import {
  addShippingCost,
  fetchShippingRate,
  fetchShippingRates,
  resetShippingRates,
  savedDetailOf,
  setRatesLoading,
  setShippingRates,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import React, { useEffect, useMemo, useState } from "react";
import {
  Controller,
  FieldErrors,
  UseFormClearErrors,
  UseFormRegister,
  UseFormSetValue,
  useWatch,
} from "react-hook-form";
import MultiAddressShipping from "./MultiAddressShipping";
import ShipToSingleAddressModal from "./ShipToSingleAddressModal";

const rateRowCls = (selected: boolean, enabled: boolean) =>
  cn(
    "flex items-center gap-4 px-5 py-[14px] transition-colors",
    enabled
      ? "cursor-pointer hover:bg-[#ebebeb]"
      : "cursor-not-allowed opacity-50",
    selected && "bg-[#ebebeb]",
  );

const rateRadioCls =
  "appearance-none shrink-0 w-[24px] h-[24px] rounded-full border border-[#d9d9d9] bg-white checked:border-2 checked:border-[#FF482E] checked:bg-[#FF482E] checked:shadow-[inset_0_0_0_4px_#fff]";

interface ShippingStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors;
  control: any;
  setValue: UseFormSetValue<any>;
  clearErrors: UseFormClearErrors<any>;
  onContinue: () => void;
  countryList: Array<{ name: string; code: string }>;
  stateList: Array<{ name: string; code: string }>;
  cityList: Array<{ name: string }>;
  isActive: boolean;
  isCompleted: boolean;
  onEdit?: () => void;
  shippingInfo?: {
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    country: string;
    zip: string;
    company: string;
    address1: string;
    address2: string;
    phone: string;
  };
  watchedShippingMethod?: string;
  shippingError?: string | null;
  onAddressSelect?: (address: any) => void;
}

// Har product = apna alag package
function buildFedExPackages(products: any[]) {
  return products.map((p) => ({
    weight: {
      value: parseFloat(p.dimensions?.weight) || 1,
      units: "LB",
    },
    dimensions: {
      length: parseFloat(p.dimensions?.depth) || 10,
      width: parseFloat(p.dimensions?.width) || 6,
      height: parseFloat(p.dimensions?.height) || 4,
      units: "IN",
    },
    declaredValue: {
      amount: parseFloat(p.price) || 0,
      currency: getBaseCurrency(),
    },
  }));
}
export function calculatePackage(products: any[]) {
  const totalWeight = products.reduce((sum, p) => {
    const weight = parseFloat(p.dimensions?.weight) || 1;
    const qty = p.quantity || 1;
    return sum + weight * qty;
  }, 0);

  const orderTotal = products.reduce((sum, p) => {
    const price = parseFloat(p.price) || 1;
    const qty = p.quantity || 1;
    return sum + price * qty;
  }, 0);

  const itemCount = products.reduce((sum, p) => sum + (p.quantity || 1), 0);

  const maxLength = Math.max(
    ...products.map((p) => parseFloat(p.dimensions?.depth) || 1),
  );
  const maxWidth = Math.max(
    ...products.map((p) => parseFloat(p.dimensions?.width) || 1),
  );
  const maxHeight = Math.max(
    ...products.map((p) => parseFloat(p.dimensions?.height) || 1),
  );

  return {
    total_weight: totalWeight, // fallback if data missing
    weight_unit: "LB",
    // package_length: maxLength,
    // package_width: maxWidth,
    // package_height: maxHeight,
    // dimension_unit: "IN",
    order_total: orderTotal,
    item_count: itemCount,
    package_value: orderTotal,
  };
}

// The shipping rate saved on the cart, or null if none applies any more
// (e.g. a saved fixed-shipping rate after the cart changed).
export function getSavedShippingRate(
  shippingDetail: any,
  productShippingRate: { service_type: string } | null,
) {
  const rate = shippingDetail?.rate;
  if (!rate) return null;
  if (
    PRODUCT_SHIPPING_TYPES.includes(rate.service_type) &&
    rate.service_type !== productShippingRate?.service_type
  )
    return null;
  return rate;
}

const hasFixedShipping = (p: any) => Number(p?.fixedShippingCost) > 0.0;
const hasFreeShipping = (p: any) => Boolean(p?.freeShipping);

export function getProductShippingRate(products: any[]) {
  if (!products?.length) return null;
  if (!products.every((p) => hasFixedShipping(p) || hasFreeShipping(p)))
    return null;

  if (products.some(hasFixedShipping)) {
    const total = products.reduce(
      (sum, p) =>
        hasFixedShipping(p)
          ? sum + Number(p.fixedShippingCost) * (p.quantity || 1)
          : sum,
      0,
    );
    return {
      method_id: "fixed_shipping",
      service_type: "fixed_shipping",
      method_type: "fixed_shipping",
      display_name: "Fixed Shipping",
      total_charge: Number(total.toFixed(2)),
      currency: getBaseCurrency(), // product fixedShippingCost is in the store default currency
      is_fedex: false,
    };
  }

  return {
    method_id: "free_shipping",
    service_type: "free_shipping",
    method_type: "free_shipping",
    display_name: "Free Shipping",
    total_charge: 0,
    currency: getBaseCurrency(),
    is_fedex: false,
  };
}
const ShippingStep: React.FC<ShippingStepProps> = ({
  register,
  errors,
  control,
  setValue,
  clearErrors,
  onContinue,
  countryList,
  stateList,
  cityList,
  isActive,
  isCompleted,
  onEdit,
  shippingInfo,
  watchedShippingMethod,
  onAddressSelect,
  shippingError,
}) => {
  const { shippingRates, ratesLoader } = useAppSelector(
    (state) => state.shippingZone,
  );

  const dispatch = useAppDispatch();
  const formatRate = useFormatRate();
  const toCartRate = useCartRate();
  const selectedCurrency = useAppSelector(
    (state: RootState) => state.currency.selectedCurrency,
  );
  const cart = useAppSelector((state: RootState) => state?.carts?.items);
  const auth = useAppSelector((state: RootState) => state?.auth);
  const shippingCostLoading = useAppSelector(
    (state: RootState) => state.shippingZone?.loading,
  );
  const { address, loading, customerAddresses } = useAppSelector(
    (state: RootState) => state.myaccount,
  );
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState<any>(
    "ENTER A NEW ADDRESS",
  );
  // const [completedDestinations, setCompletedDestinations] = useState<any[]>([]);
  const { isMultiAddress, completedDestinations, destShippingRates } =
    useAppSelector((state) => state.multiAddress);

  const [showSingleAddressModal, setShowSingleAddressModal] = useState(false);
  const [addressMode, setAddressMode] = useState<"none" | "selected" | "new">(
    "none",
  );
  const { saveDetail } = useAppSelector((state) => state.shippingZone);

  const userAddresses = Array.isArray(customerAddresses)
    ? customerAddresses?.map((item: any) => ({
        id: item.id,
        storeId: item.store_id,
        customerId: item.customer_id,
        firstName: item.first_name,
        lastName: item.last_name,
        companyName: item.company_name,
        phone: item.phone_number,
        addressLine1: item.address_line_1,
        addressLine2: item.address_line_2,
        city: item.city,
        state: item.state,
        zip: item.zip,
        country: item.country,
        isDefault: item.is_default,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      }))
    : [];
  // Watch form values to check if shipping address is complete
  const firstName = useWatch({ control, name: "firstName" });
  const lastName = useWatch({ control, name: "lastName" });
  const address1 = useWatch({ control, name: "address1" });
  const city = useWatch({ control, name: "city" });
  const country = useWatch({ control, name: "country" });
  const zip = useWatch({ control, name: "zip" });
  const state = useWatch({ control, name: "state" });
  const hasPostalCode = !countriesWithoutPostalCode.includes(country);
  console.log("stateList", stateList);

  const getDestRate = (dest: any) => {
    if (!dest.selectedShippingMethod) return null;

    const rates = destShippingRates[dest.id] || [];
    const rate = rates.find(
      (r: any) => r.service_type === dest.selectedShippingMethod,
    );
    return rate || null;
  };

  const isShippingComplete = useMemo(() => {
    return !!(
      firstName?.trim() &&
      lastName?.trim() &&
      address1?.trim() &&
      city?.trim() &&
      country?.trim() &&
      zip?.trim()
    );
  }, [firstName, lastName, address1, city, country, zip]);
  const productShippingRate = useMemo(
    () => getProductShippingRate(cart),
    [cart],
  );

  // Fixed/free shipping mode mein rate seedha redux mein set karo (API call nahi)
  useEffect(() => {
    if (productShippingRate) {
      dispatch(setShippingRates([productShippingRate]));
    } else if (
      shippingRates?.some((r: any) =>
        PRODUCT_SHIPPING_TYPES.includes(r?.service_type),
      )
    ) {
      dispatch(resetShippingRates());
    }
  }, [productShippingRate?.service_type, productShippingRate?.total_charge]);

  useEffect(() => {
    if (
      PRODUCT_SHIPPING_TYPES.includes(watchedShippingMethod || "") &&
      watchedShippingMethod !== productShippingRate?.service_type &&
      !shippingRates?.some((r: any) => r.service_type === watchedShippingMethod)
    ) {
      setValue("shippingMethod", "");
    }
  }, [watchedShippingMethod, productShippingRate?.service_type, shippingRates]);

  const hasCart = (cart?.length ?? 0) > 0;
  useEffect(() => {
    if (productShippingRate) return;
    if (!city?.trim() && !country?.trim() && !zip?.trim()) return;
    if (country?.trim() && cart?.length && (!hasPostalCode || zip?.trim())) {
      const pkg = calculatePackage(cart);
      // Loader on now, not after the debounce — otherwise nothing seems to
      // happen until the new rates suddenly appear
      dispatch(setRatesLoading(true));
      let fired = false;
      const timer = setTimeout(() => {
        fired = true;
        dispatch(resetShippingRates());
        dispatch(
          fetchShippingRates({
            data: {
              destination: {
                country_code: country?.trim(),
                ...(state?.trim() && {
                  state: state.trim(),
                }),
                ...(zip?.trim() && {
                  postal_code: zip.trim(),
                }),
                ...(city?.trim() && { city: city.trim() }),
              },
              package: pkg,
            },
          }),
        );
      }, 600);

      return () => {
        clearTimeout(timer);
        // Debounce cancelled before the request went out (the next run turns
        // the loader back on if it schedules another quote)
        if (!fired) dispatch(setRatesLoading(false));
      };
    }
    // Re-quote when the currency changes too: carrier rates are quoted in the
    // selected currency, so old quotes would be in the previous one.
    // hasCart: on load the address is often filled before the cart arrives;
    // the quote has to go out once the cart loads, or the restored shipping
    // method matches no rate and shipping shows 0.
  }, [city, country, zip, state, selectedCurrency, hasCart]);

  useEffect(() => {
    if (!auth?.isAuthenticated || !userAddresses?.length) {
      setAddressMode("new");
      return;
    }
    // ✅ Agar saved data hai toh "new" mode mein raho
    if (saveDetail?.shipping_form_data?.firstName) {
      setAddressMode("new");
    }
  }, [auth?.isAuthenticated, userAddresses, saveDetail]);

  const saveShippingMethod = async (serviceType: string, rate?: any) => {
    const selectedRate =
      rate || shippingRates?.find((r: any) => r.service_type === serviceType);

    const shippingData: any = {
      country: country?.trim(),
      city: city?.trim(),
      state: state?.trim(),
      zip: zip?.trim(),
      cartId: cart?.map((item) => item.cartItemId),
      rate: toCartRate(selectedRate),
    };
    await dispatch(addShippingCost(shippingData))
      .unwrap()
      .then((res: any) => {
        // The save response already updated the saved detail: no re-read
        if (!savedDetailOf(res)) dispatch(fetchShippingRate());
      });
  };

  // After a re-quote (currency switch, address edit), keep the shopper's chosen
  // method and save it again at its new price, so the rate saved on the cart
  // is always in the current currency and matches the list.
  const savedRate = useAppSelector(
    (state: RootState) => (state.shippingZone as any)?.shippingDetail?.rate,
  );
  useEffect(() => {
    if (productShippingRate || !watchedShippingMethod) return;
    const rate = shippingRates?.find(
      (r: any) => r.service_type === watchedShippingMethod,
    );
    if (!rate) return;
    const sameAsSaved =
      savedRate?.service_type === rate.service_type &&
      Number(savedRate?.total_charge) === Number(rate.total_charge);
    if (sameAsSaved) return;
    saveShippingMethod(watchedShippingMethod, rate).catch(() => {});
  }, [shippingRates]);

  // Fixed/free shipping ka sirf ek option hai, address complete hote hi auto select
  useEffect(() => {
    if (!productShippingRate || !isShippingComplete || !isActive) return;
    setValue("shippingMethod", productShippingRate.service_type);
    clearErrors("shippingMethod");
    saveShippingMethod(
      productShippingRate.service_type,
      productShippingRate,
    ).catch(() => {});
  }, [
    productShippingRate?.service_type,
    productShippingRate?.total_charge,
    isShippingComplete,
    isActive,
  ]);

  if (isCompleted && !isActive) {
    if (isMultiAddress) {
      return (
        <div className="flex items-start justify-between">
          <div className="space-y-6">
            {/* Destinations list — pass from parent */}
            {completedDestinations?.map((dest: any, index: number) => {
              const grouped: Record<string, number> = {};
              dest.allocatedItems?.forEach((slot: string) => {
                const id = slot.split("-")[0];
                grouped[id] = (grouped[id] || 0) + 1;
              });
              // ✅ Rate find karo
              const rate = getDestRate(dest);
              const rateLabel = rate
                ? rate.is_fedex
                  ? `${rate.service_name}`
                  : rate.display_name
                : dest.selectedShippingMethod || "";
              return (
                <div key={dest.id} className="space-y-1">
                  <p className="font-bold text-gray-800 text-base">
                    Destination #{index + 1}
                  </p>
                  {dest.address && (
                    <>
                      <p className="text-sm text-gray-600">
                        {dest.address.firstName} {dest.address.lastName}
                      </p>
                      <p className="text-sm text-gray-600">
                        {dest.address.address1}
                      </p>
                      <p className="text-sm text-gray-600">
                        {dest.address.city && `${dest.address.city}, `}
                        {dest.address.state && `${dest.address.state}, `}
                        {dest.address.country}
                        {dest.address.zip && ` ${dest.address.zip}`}
                      </p>
                    </>
                  )}
                  <p className="text-sm text-gray-600 mt-2">
                    {dest.allocatedItems?.length} Items
                  </p>
                  {Object.entries(grouped).map(([itemId, count]) => {
                    const item = cart.find((c: any) => String(c.id) === itemId);
                    return item ? (
                      <p key={itemId} className="text-xs text-gray-600">
                        {count} x {item.name}
                      </p>
                    ) : null;
                  })}
                  {/* {dest.selectedShippingMethod && (
                    <div className="mt-1">
                      <p className="text-xs text-gray-600">{rateLabel}</p>
                      <p className="text-xs text-gray-600 ml-2">
                        {formatRate(rate ?? { total_charge: 0, currency: getBaseCurrency() })}
                      </p>
                    </div>
                  )} */}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onEdit}
            className="text-[13px] text-[#333333] hover:text-[#FF482E] shrink-0"
          >
            Edit
          </button>
        </div>
      );
    }
    const selectedRate: any =
      productShippingRate?.service_type === watchedShippingMethod
        ? productShippingRate
        : shippingRates?.find(
            (r: any) => r.service_type === watchedShippingMethod,
          );

    return (
      <div className="flex items-start justify-between gap-6 w-full">
        <div className="text-base text-gray-600 min-w-0 flex-1">
          <p className="font-medium text-[13px] text-[#545454]">
            {shippingInfo?.firstName} {shippingInfo?.lastName}
          </p>
          <p className=" text-[#545454] text-[13px]">
            {shippingInfo?.company} {shippingInfo?.phone}
          </p>
          <p className=" text-[#545454] text-[13px]">
            {shippingInfo?.address1}{" "}
            {shippingInfo?.address2 ? ` / ${shippingInfo.address2}` : ""}
          </p>
          <p className="text-[13px] text-[#545454]">
            {shippingInfo?.city}, {shippingInfo?.state} {shippingInfo?.zip}{" "}
            {shippingInfo?.country ? ` / ${shippingInfo.country}` : ""}{" "}
          </p>
          {(ratesLoader || shippingCostLoading) && !productShippingRate ? (
            // Collapsed step: re-quoting (e.g. after a currency switch)
            <p className="mt-3 pt-3 border-t border-[#e5e5e5] text-[13px] text-[#545454] flex items-center gap-2">
              <span className="h-4 w-4 rounded-full border-2 border-gray-300 border-t-[#FF482E] animate-spin" />
              Updating shipping rates…
            </p>
          ) : (
            selectedRate && (
              <p className="mt-3 pt-3 border-t border-[#e5e5e5] text-[13px] text-[#545454]">
                {selectedRate.is_fedex
                  ? `FedEx (${selectedRate.service_name})`
                  : selectedRate.display_name}
                <span className="ml-3">
                  {Number(selectedRate.total_charge) === 0
                    ? "Free"
                    : formatRate(selectedRate)}
                </span>
              </p>
            )
          )}
        </div>
        <button
          type="button"
          onClick={onEdit}
          // Mobile: sits on the step heading row (parent is relative)
          className="text-[13px] text-[#333333] hover:text-[#FF482E] shrink-0 max-md:absolute max-md:top-8 max-md:right-6"
        >
          Edit
        </button>
      </div>
    );
  }

  if (!isActive) return null;

  return (
    <div className="space-y-6">
      {showSingleAddressModal && (
        <ShipToSingleAddressModal
          open={showSingleAddressModal}
          onClose={() => setShowSingleAddressModal(false)}
        />
      )}
      {/* Shipping Address */}
      <div>
        <div className="flex justify-between items-center">
          <h3 className="text-[15px] font-normal mb-4 text-[#333333]">
            {isMultiAddress
              ? "Choose where to ship each item"
              : "Shipping Address"}
          </h3>
          {/* temperary comment */}
          {/* {cart?.reduce((sum, item) => sum + (item.quantity || 1), 0) > 1 && (
            <button
              type="button"
              onClick={() => {
                if (isMultiAddress) {
                  setShowSingleAddressModal(true);
                } else {
                  localStorage.removeItem(CHECKOUT_STORAGE_KEY);
                  dispatch(setIsMultiAddress(true));
                }
                dispatch(removeShippingRate()).finally(() => {
                  dispatch(fetchShippingRate({}));
                  dispatch(resetShippingRates());
                });
              }}
              className="text-[13px] text-[#333333] hover:underline font-normal"
            >
              {isMultiAddress
                ? "Ship to a single address"
                : "Ship to multiple addresses"}
            </button>
          )} */}
        </div>
        {!isMultiAddress &&
          auth?.isAuthenticated &&
          userAddresses?.length > 0 && (
            <div className="relative mb-4">
              {/* Trigger */}
              <button
                type="button"
                className="w-full  border border-[#cac9c9] px-3 py-3 text-left text-sm text-[#545454] bg-white flex justify-between items-center"
                onClick={() => {
                  if (!productShippingRate) dispatch(resetShippingRates());
                  setIsOpen(!isOpen);
                }}
              >
                {typeof selectedLabel === "object" ? (
                  <div className="space-y-0.5">
                    <p className="font-semibold uppercase">
                      {selectedLabel.firstName} {selectedLabel.lastName}
                    </p>
                    {(selectedLabel.companyName || selectedLabel.phone) && (
                      <p className="uppercase">
                        {selectedLabel.companyName} {selectedLabel.phone}
                      </p>
                    )}
                    <p className="uppercase">
                      {selectedLabel.addressLine1}
                      {selectedLabel.addressLine2 &&
                        ` / ${selectedLabel.addressLine2}`}
                    </p>
                    <p className="uppercase">
                      {selectedLabel.city}, {selectedLabel.state},{" "}
                      {selectedLabel.zip} / {selectedLabel.country}
                    </p>
                  </div>
                ) : (
                  <span>{selectedLabel}</span>
                )}
                <span className="text-xs mt-1">▼</span>
              </button>

              {/* Dropdown List */}
              {isOpen && (
                <div className="absolute z-50 w-full border border-[#cac9c9] bg-white shadow-lg max-h-72 overflow-y-auto">
                  {/* Default option */}
                  <div
                    className="px-3 py-2 text-2xl hover:bg-gray-100 cursor-pointer"
                    onClick={() => {
                      // dispatch(resetShippingRates())
                      setSelectedLabel("ENTER A NEW ADDRESS");
                      setAddressMode("new"); // ✅ form fields show honge
                      setIsOpen(false);
                      // ✅ existing form fields clear karo
                      setValue("firstName", "");
                      setValue("lastName", "");
                      setValue("address1", "");
                      setValue("city", "");
                      setValue("country", "");
                      setValue("state", "");
                      setValue("zip", "");
                    }}
                  >
                    ENTER A NEW ADDRESS
                  </div>

                  {/* Address options */}
                  {/* {address?.addresses?.map((item: any, i: number) => ( */}
                  {userAddresses?.map((item: any, i: number) => (
                    <div
                      key={i}
                      className="px-3 py-2 text-sm hover:bg-gray-100 cursor-pointer border-t border-gray-100"
                      onClick={() => {
                        setSelectedLabel(item);
                        setAddressMode("selected");
                        setIsOpen(false);
                        onAddressSelect?.(item);
                        // ✅ form fields update karo

                        if (productShippingRate) return;
                        if (
                          !item?.city?.trim() &&
                          !item?.country?.trim() &&
                          !item?.zip?.trim() &&
                          !item?.state?.trim()
                        )
                          return;
                        if (
                          item?.city?.trim() &&
                          item?.country?.trim() &&
                          item?.zip?.trim() &&
                          item?.state?.trim() &&
                          cart?.length
                        ) {
                          const pkg = calculatePackage(cart);
                          dispatch(
                            fetchShippingRates({
                              data: {
                                destination: {
                                  country_code: item?.country?.trim(),
                                  state: item?.state?.trim(),
                                  postal_code: item?.zip?.trim(),
                                  ...(city?.trim() && {
                                    city: item?.city.trim(),
                                  }),
                                },
                                package: pkg,
                              },
                            }),
                          );
                        }
                      }}
                    >
                      <p className="font-medium text-[13px] text-[#545454]">
                        {item.firstName} {item.lastName}
                      </p>
                      <p className=" text-[#545454] text-[13px]">
                        {item.companyName} {item.phone}
                      </p>
                      <p className=" text-[#545454] text-[13px]">
                        {item.addressLine1} / {item.addressLine2}
                      </p>
                      <p className="text-[13px] text-[#545454]">
                        {item.city}, {item.state} {item.zip} / {item.country}
                      </p>
                      <p className="text-[13px] text-[#545454]"></p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        {isMultiAddress ? (
          <MultiAddressShipping
            cart={cart}
            shippingRates={shippingRates || []}
            onContinue={onContinue}
            // ✅ MultiAddressShipping
            onSingleAddress={() => dispatch(setIsMultiAddress(false))}
            onComplete={(destinations: any) => {
              dispatch(setCompletedDestinations(destinations));
            }}
          />
        ) : (
          <>
            {(addressMode === "new" || addressMode === "none") && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col">
                    <label
                      htmlFor="firstName"
                      className="text-[13px] font-medium mb-2 text-[#333333]"
                    >
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <Input
                      id="firstName"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                        errors.firstName ? "border-red-500" : ""
                      }`}
                      {...register("firstName", {
                        required: "First name is required",
                      })}
                    />
                    {errors.firstName && (
                      <p className="text-sm text-red-500 mt-1">
                        {errors.firstName.message as string}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col">
                    <label
                      htmlFor="lastName"
                      className="text-[13px] font-medium mb-2 text-[#333333]"
                    >
                      Last Name <span className="text-red-500">*</span>
                    </label>
                    <Input
                      id="lastName"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                        errors.lastName ? "border-red-500" : ""
                      }`}
                      {...register("lastName", {
                        required: "Last name is required",
                      })}
                    />
                    {errors.lastName && (
                      <p className="text-sm text-red-500 mt-1">
                        {errors.lastName.message as string}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="company"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    Company Name <span>(Optional)</span>
                  </label>
                  <Input
                    id="company"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb]"
                    {...register("company")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="phone"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    Phone Number <span>(Optional)</span>
                  </label>
                  <Input
                    id="phone"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb]"
                    {...register("phone")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="address1"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    Address Line 1 <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="address1"
                    type="text"
                    className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                      errors.address1 ? "border-red-500" : ""
                    }`}
                    {...register("address1", {
                      required: "Address is required",
                    })}
                  />
                  {errors.address1 && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.address1.message as string}
                    </p>
                  )}
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="address2"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    Address Line 2 <span>(Optional)</span>
                  </label>
                  <Input
                    id="address2"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb]"
                    {...register("address2")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="city"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    City <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="city"
                    type="text"
                    className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${errors.city ? "border-red-500" : ""}`}
                    {...register("city", {
                      required: "City is required",
                    })}
                  />
                  {errors.city && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.city.message as string}
                    </p>
                  )}
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="country"
                    className="text-[13px] font-medium mb-2 text-[#333333]"
                  >
                    Country <span className="text-red-500">*</span>
                  </label>
                  <Controller
                    name="country"
                    control={control}
                    rules={{ required: "Country is required" }}
                    render={({ field }) => (
                      <Select
                        onValueChange={(val) => {
                          field.onChange(val);
                          setValue("state", ""); //  state reset
                          if (countriesWithoutPostalCode.includes(val)) {
                            clearErrors("zip");
                          }
                        }}
                        // onValueChange={field.onChange}
                        value={field.value}
                      >
                        <SelectTrigger
                          className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                            errors.country ? "border-red-500" : ""
                          }`}
                        >
                          <SelectValue placeholder="Select country" />
                        </SelectTrigger>
                        <SelectContent>
                          {countryList.map((country) => (
                            <SelectItem key={country.code} value={country.code}>
                              {country.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.country && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.country.message as string}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="flex flex-col">
                    <label
                      htmlFor="state"
                      className="text-[13px] font-medium mb-2 text-[#333333] flex items-baseline"
                    >
                      <span className="">State/Province</span>
                      {stateList.length > 0 ? (
                        <span className="text-red-500 ml-1">*</span>
                      ) : (
                        <span className="shrink-0">(Optional)</span>
                      )}
                    </label>
                    {stateList.length > 0 ? (
                      <Controller
                        name="state"
                        disabled={!country?.trim()}
                        control={control}
                        rules={{ required: "State/Province is required" }}
                        render={({ field }) => (
                          <Select
                            // field.onChange sets the value; register's onChange
                            // wants a DOM event, not the picked code
                            onValueChange={field.onChange}
                            value={field.value}
                          >
                            <SelectTrigger
                              className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                                errors.state ? "border-red-500" : ""
                              }`}
                            >
                              <SelectValue placeholder="Select state/province" />
                            </SelectTrigger>
                            <SelectContent>
                              {stateList.map((state) => (
                                <SelectItem key={state.code} value={state.code}>
                                  {state.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    ) : (
                      <Input
                        id="state"
                        type="text"
                        className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                          errors.state ? "border-red-500" : ""
                        }`}
                        {...register("state")}
                      />
                    )}
                    {errors.state && (
                      <p className="text-sm text-red-500 mt-1">
                        {errors.state.message as string}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col">
                    <label
                      htmlFor="zip"
                      className="mb-2 flex items-baseline justify-between gap-2 text-[13px] text-[#333333]"
                    >
                      <span>
                        Postal Code{" "}
                        {hasPostalCode && (
                          <span className="text-red-500">*</span>
                        )}
                      </span>
                      {!hasPostalCode && (
                        <span className="shrink-0 text-gray-400">
                          (Optional)
                        </span>
                      )}
                    </label>
                    <Input
                      id="zip"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-[#ebebeb] ${
                        errors.zip ? "border-red-500" : ""
                      }`}
                      {...register("zip", {
                        validate: (value) => {
                          if (hasPostalCode && !value) {
                            return "Postal code is required";
                          }
                          return true;
                        },
                      })}
                    />
                    {errors.zip && (
                      <p className="text-sm text-red-500 mt-1">
                        {errors.zip.message as string}
                      </p>
                    )}
                  </div>
                </div>
                {auth?.isAuthenticated && (
                  <div className="flex items-center gap-2 mt-4">
                    <input
                      type="checkbox"
                      id="isSaveAddressForShipping"
                      {...register("isSaveAddressForShipping")}
                      className="w-4 h-4"
                    />
                    <label
                      htmlFor="isSaveAddressForShipping"
                      className="text-[13px] text-[#545454]"
                    >
                      Save this address in my address book.
                    </label>
                  </div>
                )}
              </>
            )}
            <div className="flex items-center gap-2 mt-4">
              <input
                type="checkbox"
                id="billingSame"
                {...register("billingSame")}
                className="w-4 h-4 accent-[#FF482E]"
              />
              <label
                htmlFor="billingSame"
                className="text-[13px] text-[#333333]"
              >
                My Billing address is the same as my Shipping address
              </label>
            </div>
          </>
        )}
      </div>

      {!isMultiAddress && (
        <>
          {/* Shipping Method */}
          <div>
            <h3
              className={cn(
                "mb-3 text-[16px] font-normal",
                errors.shippingMethod ? "text-red-500" : "text-[#333333]",
              )}
            >
              Shipping Method
            </h3>

            {!isShippingComplete && (
              <p className="text-sm text-amber-600 mb-3 bg-amber-50 p-3 rounded border border-amber-200">
                Please complete all required shipping address fields to select a
                shipping method.
              </p>
            )}
            {shippingError && (
              <p className="text-[12px] text-red-500 mb-3">{shippingError}</p>
            )}

            {(productShippingRate ||
              ratesLoader ||
              shippingRates?.length > 0) && (
              <div className="border border-[#e5e5e5] rounded-[4px] overflow-hidden divide-y divide-[#ebebeb]">
                {productShippingRate ? (
                  <label
                    className={rateRowCls(
                      watchedShippingMethod == productShippingRate.service_type,
                      isShippingComplete,
                    )}
                  >
                    <input
                      type="radio"
                      value={productShippingRate.service_type}
                      {...register("shippingMethod", {
                        required: "Please select a shipping method",
                      })}
                      onChange={async (e) => {
                        register("shippingMethod").onChange(e); // keep react-hook-form in sync

                        await saveShippingMethod(
                          e.target.value,
                          productShippingRate,
                        );
                      }}
                      className={rateRadioCls}
                      disabled={!isShippingComplete}
                    />
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-4">
                      <span
                        className={cn(
                          "text-[15px] leading-[1.5] text-[#333333]",
                          watchedShippingMethod ==
                            productShippingRate.service_type && "font-medium",
                        )}
                      >
                        {productShippingRate.display_name}
                      </span>
                      <span className="text-[15px] text-[#333333] shrink-0">
                        {formatRate(productShippingRate)}
                      </span>
                    </div>
                  </label>
                ) : ratesLoader ? (
                  // Skeleton
                  Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-4 px-5 py-[14px]"
                    >
                      {/* Radio circle */}
                      <div className="w-[24px] h-[24px] rounded-full border border-gray-200 shrink-0 animate-pulse" />

                      <div className="min-w-0 flex-1 flex items-center justify-between gap-3">
                        {/* Left: service name */}
                        <div className="flex items-center gap-2">
                          <div className="h-4 bg-gray-200 rounded animate-pulse w-12" />
                          <div className="h-4 bg-gray-200 rounded animate-pulse w-32" />
                        </div>

                        {/* Right: price */}
                        <div className="h-4 bg-gray-200 rounded animate-pulse w-14 shrink-0" />
                      </div>
                    </div>
                  ))
                ) : (
                  shippingRates?.map((rate, i) => {
                    return (
                      <label
                        key={`${rate.method_id}-${rate.service_type}`}
                        className={rateRowCls(
                          watchedShippingMethod == rate.service_type,
                          isShippingComplete,
                        )}
                      >
                        <input
                          type="radio"
                          value={rate.service_type}
                          {...register("shippingMethod", {
                            required: "Please select a shipping method",
                            validate: () => {
                              if (
                                !shippingRates ||
                                shippingRates.length === 0
                              ) {
                                return "No shipping method is available";
                              }

                              return true;
                            },
                          })}
                          onChange={async (e) => {
                            register("shippingMethod").onChange(e); // keep react-hook-form in sync
                            await saveShippingMethod(e.target.value);
                          }}
                          className={rateRadioCls}
                          disabled={!isShippingComplete}
                        />
                        <div className="min-w-0 flex-1 flex items-center justify-between gap-4">
                          <div className="min-w-0 text-[15px] leading-[1.5] text-[#333333]">
                            <p
                              className={cn(
                                watchedShippingMethod == rate.service_type &&
                                  "font-medium",
                              )}
                            >
                              {rate.is_fedex
                                ? `FedEx (${rate.service_name})`
                                : rate.display_name}
                            </p>
                          </div>
                          <span className="text-[15px] text-[#333333] shrink-0">
                            {formatRate(rate)}
                          </span>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            )}

            {errors.shippingMethod && (
              <p className="text-sm text-red-500 mt-2">
                {errors.shippingMethod.message as string}
              </p>
            )}
          </div>

          {/* Order Comments */}
          <div className="flex flex-col">
            <label
              htmlFor="orderComment"
              className="text-[15px] font-medium mb-2 text-[#333333]"
            >
              Order Comments
            </label>
            <textarea
              id="orderComment"
              rows={4}
              className="w-full border border-[#ebebeb] rounded-[4px] p-3 text-[13px]! resize-none max-h-[45px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-300 focus-visible:border-orange-500"
              {...register("orderComment")}
              placeholder="Add any special instructions..."
            />
          </div>

          <button
            disabled={ratesLoader || shippingCostLoading}
            type="button"
            onClick={() => {
              onContinue();
            }}
            className="btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed!"
          >
            {(ratesLoader || shippingCostLoading) && (
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full border-2 border-white/40 border-t-white animate-spin"
              />
            )}
            {ratesLoader || shippingCostLoading ? "LOADING..." : "CONTINUE"}
          </button>
        </>
      )}
    </div>
  );
};

export default ShippingStep;
