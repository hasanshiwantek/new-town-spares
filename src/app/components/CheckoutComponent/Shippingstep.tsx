"use client";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDraftCustomItems } from "@/hooks/useDraftCustomItems";
import { useCartRate, useFormatRate } from "@/hooks/useFormatPrice";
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
  isSameAddress,
  resetShippingRates,
  savedDetailOf,
  setRatesLoading,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
import StateSelect from "./StateSelect";

// "US" → "United States"; anything not a country code is shown as given
const countryNameOf = (code?: string) => {
  const value = String(code ?? "").trim();
  if (!/^[A-Za-z]{2}$/.test(value)) return value;
  try {
    return (
      new Intl.DisplayNames(["en"], { type: "region" }).of(
        value.toUpperCase(),
      ) || value
    );
  } catch {
    return value;
  }
};

const rateRowCls = (selected: boolean, enabled: boolean) =>
  cn(
    "flex items-center gap-4 px-5 py-[14px] transition-colors",
    enabled ? "cursor-pointer hover:bg-line" : "cursor-not-allowed opacity-50",
    selected && "bg-line",
  );

const rateRadioCls =
  "appearance-none shrink-0 w-[24px] h-[24px] rounded-full border border-border-muted bg-white checked:border-2 checked:border-confirmation checked:bg-confirmation checked:shadow-[inset_0_0_0_4px_white]";

const AddressWarnings = ({ warnings }: { warnings: string[] }) =>
  warnings.length > 0 && (
    <ul
      role="alert"
      className="m-0 mt-3 list-none space-y-1 rounded-[4px] border border-confirmation bg-card-bg p-3 text-[13px] leading-[19.5px] text-text-secondary"
    >
      {warnings.map((warning) => (
        <li key={warning}>{warning}</li>
      ))}
    </ul>
  );

interface ShippingStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors;
  control: any;
  setValue: UseFormSetValue<any>;
  clearErrors: UseFormClearErrors<any>;
  onContinue: () => void;
  countryList: Array<{ name: string; code: string }>;
  stateList: Array<{ name: string; code: string }>;
  // What this country needs (web/shipping/states); a guess until rulesReady
  requiresState: boolean;
  hasPostalCodes: boolean;
  rulesReady: boolean;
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
  // When backordered items ship; null when nothing is backordered
  shippingExpectationMessage?: string | null;
  // e.g. "ZIP code 90210 is not in NY. Check the address."
  addressWarnings?: string[];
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

// The shipping rate saved on the cart, or null if none is saved. Fixed and
// free shipping come from the shipping API like any other rate.
export function getSavedShippingRate(shippingDetail: any) {
  return shippingDetail?.rate || null;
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
  requiresState,
  hasPostalCodes,
  rulesReady,
  cityList,
  isActive,
  isCompleted,
  onEdit,
  shippingInfo,
  watchedShippingMethod,
  onAddressSelect,
  shippingError,
  shippingExpectationMessage,
  addressWarnings = [],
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
  const draftCustomItems = useDraftCustomItems();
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

  const userAddresses = Array.isArray(customerAddresses)
    ? customerAddresses?.map((item: any) => ({
        id: item.id,
        storeId: item.storeId,
        customerId: item.customerId,
        firstName: item.firstName,
        lastName: item.lastName,
        companyName: item.companyName,
        phone: item.phoneNumber,
        addressLine1: item.addressLine1,
        addressLine2: item.addressLine2,
        city: item.city,
        state: item.state,
        zip: item.zip,
        country: item.country,
        isDefault: item.isDefault,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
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
  // validate, not required: "required" also reads the DOM input registered
  // before, i.e. the empty free-text field shown while the states load
  const stateRules = {
    validate: (value: any) =>
      !requiresState || !!value?.trim() || "State/Province is required",
  };
  // The state and ZIP this country needs are filled in
  const hasRequiredRegion =
    !!country?.trim() &&
    (!requiresState || !!state?.trim()) &&
    (!hasPostalCodes || !!zip?.trim());

  // A saved address without a state or ZIP its country needs: open the form
  // so the shopper can fill it in
  useEffect(() => {
    if (addressMode === "selected" && rulesReady && !hasRequiredRegion)
      setAddressMode("new");
  }, [addressMode, rulesReady, hasRequiredRegion]);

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
      hasRequiredRegion
    );
  }, [firstName, lastName, address1, city, hasRequiredRegion]);
  // A draft with only custom products needs shipping rates too
  const hasCart = (cart?.length ?? 0) > 0 || draftCustomItems.length > 0;
  useEffect(() => {
    // Only once the country's rules are known and its required fields filled.
    // Multi-address: each address is quoted on its own
    if (!isMultiAddress && rulesReady && hasRequiredRegion && hasCart) {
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
    // isMultiAddress: going back to one address clears the rates, so the
    // address still in the form has to be quoted again.
  }, [
    isMultiAddress,
    city,
    country,
    zip,
    state,
    selectedCurrency,
    hasCart,
    rulesReady,
    hasRequiredRegion,
  ]);

  // Decide once, after checkout has filled the form (saved form, else the
  // oldest saved address): if that address is one of the shopper's saved
  // addresses, show it selected in the dropdown; otherwise show the fields.
  // Later changes are the shopper's own picks, so leave them alone.
  const addressModeDecidedRef = useRef(false);
  useEffect(() => {
    if (addressModeDecidedRef.current) return;
    if (!auth?.isAuthenticated) {
      setAddressMode("new");
      return;
    }
    if (!Array.isArray(customerAddresses)) return; // not loaded yet
    if (!customerAddresses.length) {
      addressModeDecidedRef.current = true;
      setAddressMode("new");
      return;
    }
    if (!address1?.trim()) return; // form not filled yet
    addressModeDecidedRef.current = true;
    const match = userAddresses.find((a: any) =>
      isSameAddress({ address1, zip, country }, a),
    );
    if (match) {
      setSelectedLabel(match);
      setAddressMode("selected");
    } else {
      setAddressMode("new");
    }
  }, [auth?.isAuthenticated, customerAddresses, address1, zip, country]);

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
    if (!watchedShippingMethod) return;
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

  // Like BigCommerce: once the address is complete and its rates are in,
  // select the first rate when no method is chosen (or the chosen one isn't
  // offered for this address), and save it on the cart
  useEffect(() => {
    if (isMultiAddress || ratesLoader || !isShippingComplete) return;
    if (!shippingRates?.length) return;
    const chosenOffered =
      !!watchedShippingMethod &&
      shippingRates.some(
        (r: any) => String(r.service_type) === String(watchedShippingMethod),
      );
    if (chosenOffered) {
      clearErrors("shippingMethod");
      return;
    }
    const first = shippingRates[0];
    const serviceType = String(first.service_type);
    setValue("shippingMethod", serviceType, { shouldDirty: true });
    clearErrors("shippingMethod");
    saveShippingMethod(serviceType, first).catch(() => {});
  }, [shippingRates, ratesLoader, isShippingComplete, isMultiAddress]);

  if (isCompleted && !isActive) {
    if (isMultiAddress) {
      return (
        <div className="space-y-3">
          {/* On the step's heading row (the step container is relative) */}
          <button
            type="button"
            onClick={onEdit}
            className="absolute top-6 right-6 text-[13px] text-text-secondary hover:text-confirmation"
          >
            Edit
          </button>
          <AddressWarnings warnings={addressWarnings} />
          {completedDestinations?.map((dest: any, index: number) => {
            const grouped: Record<string, number> = {};
            dest.allocatedItems?.forEach((slot: string) => {
              const id = slot.split("-")[0];
              grouped[id] = (grouped[id] || 0) + 1;
            });
            const itemCount = dest.allocatedItems?.length ?? 0;
            const rate = getDestRate(dest);
            const rateLabel = rate
              ? rate.is_fedex
                ? `FedEx (${rate.service_name})`
                : rate.display_name || rate.service_name
              : "";
            const a = dest.address;
            const street = [a?.address1, a?.address2]
              .filter((s) => String(s ?? "").trim())
              .join(", ");
            const region = [a?.city, a?.state, countryNameOf(a?.country)]
              .filter((s) => String(s ?? "").trim())
              .join(", ");
            return (
              <div
                key={dest.id}
                className="border border-card-border rounded-md bg-white p-3"
              >
                <p className="font-semibold text-[14px] text-text-secondary">
                  Destination #{index + 1}
                </p>
                {a && (
                  <div className="mt-3 text-[12px] leading-[1.5] text-text-primary">
                    <p>
                      {a.firstName} {a.lastName}
                    </p>
                    {street && <p>{street}</p>}
                    <p>
                      {region}
                      {a.zip ? ` ${a.zip}` : ""}
                    </p>
                  </div>
                )}
                <div className="mt-3 pt-3 border-t border-card-border">
                  <p className="font-semibold text-[14px] text-text-secondary">
                    {itemCount} {itemCount === 1 ? "Item" : "Items"}
                  </p>
                  {Object.entries(grouped).map(([itemId, count]) => {
                    const item = cart.find((c: any) => String(c.id) === itemId);
                    return item ? (
                      <p
                        key={itemId}
                        className="mt-1 text-[12px] text-text-primary"
                      >
                        <span className="font-semibold text-text-secondary">
                          {count} x
                        </span>{" "}
                        {item.name}
                      </p>
                    ) : null;
                  })}
                </div>
                {rate && (
                  <div className="mt-3 pt-3 border-t border-card-border text-[13px] text-text-secondary">
                    {rateLabel}
                    <span className="ml-2">{formatRate(rate)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }
    const selectedRate: any = shippingRates?.find(
      (r: any) => r.service_type === watchedShippingMethod,
    );

    return (
      <div className="flex items-start justify-between gap-6 w-full">
        <div className="text-base text-gray-600 min-w-0 flex-1">
          <p className="font-medium text-[13px] text-text-primary">
            {shippingInfo?.firstName} {shippingInfo?.lastName}
          </p>
          <p className=" text-text-primary text-[13px]">
            {shippingInfo?.company} {shippingInfo?.phone}
          </p>
          <p className=" text-text-primary text-[13px]">
            {shippingInfo?.address1}{" "}
            {shippingInfo?.address2 ? ` / ${shippingInfo.address2}` : ""}
          </p>
          <p className="text-[13px] text-text-primary">
            {shippingInfo?.city}, {shippingInfo?.state} {shippingInfo?.zip}{" "}
            {shippingInfo?.country ? ` / ${shippingInfo.country}` : ""}{" "}
          </p>
          <AddressWarnings warnings={addressWarnings} />
          {ratesLoader || shippingCostLoading ? (
            // Collapsed step: re-quoting (e.g. after a currency switch)
            <p className="mt-3 pt-3 border-t border-card-border text-[13px] text-text-primary flex items-center gap-2">
              <span className="h-4 w-4 rounded-full border-2 border-gray-300 border-t-confirmation animate-spin" />
              Updating shipping rates…
            </p>
          ) : (
            selectedRate && (
              <p className="mt-3 pt-3 border-t border-card-border text-[13px] text-text-primary">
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
          className="text-[13px] text-text-secondary hover:text-confirmation shrink-0 max-md:absolute max-md:top-8 max-md:right-6"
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
          <h3 className="text-[15px] font-normal mb-4 text-text-secondary">
            {isMultiAddress
              ? "Choose where to ship each item"
              : "Shipping Address"}
          </h3>
          {/* temperary comment */}
          {cart?.reduce((sum, item) => sum + (item?.quantity || 1), 0) > 1 && (
            <button
              type="button"
              onClick={() => {
                if (isMultiAddress) {
                  setShowSingleAddressModal(true);
                } else {
                  // localStorage.removeItem(CHECKOUT_STORAGE_KEY);
                  dispatch(setIsMultiAddress(true));
                }
                // dispatch(removeShippingRate()).finally(() => {
                //   dispatch(fetchShippingRate({}));
                //   dispatch(resetShippingRates());
                // });
              }}
              className="text-[13px] text-text-secondary hover:underline font-normal"
            >
              {isMultiAddress
                ? "Ship to a single address"
                : "Ship to multiple addresses"}
            </button>
          )}
        </div>
        {!isMultiAddress &&
          auth?.isAuthenticated &&
          userAddresses?.length > 0 && (
            <div className="relative mb-4">
              {/* Trigger */}
              <button
                type="button"
                className="w-full  border border-line-field px-3 py-3 text-left text-sm text-text-primary bg-white flex justify-between items-center"
                onClick={() => {
                  dispatch(resetShippingRates());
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
                <div className="absolute z-50 w-full border border-line-field bg-white shadow-lg max-h-72 overflow-y-auto">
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

                        if (
                          !item?.city?.trim() &&
                          !item?.country?.trim() &&
                          !item?.zip?.trim() &&
                          !item?.state?.trim()
                        )
                          return;
                        // Same country: its rules are known. Another country
                        // is quoted by the effect above once they load.
                        if (
                          rulesReady &&
                          item?.country === country &&
                          (!requiresState || item?.state?.trim()) &&
                          (!hasPostalCodes || item?.zip?.trim()) &&
                          hasCart
                        ) {
                          const pkg = calculatePackage(cart);
                          dispatch(
                            fetchShippingRates({
                              data: {
                                destination: {
                                  country_code: item?.country?.trim(),
                                  ...(item?.state?.trim() && {
                                    state: item.state.trim(),
                                  }),
                                  ...(item?.zip?.trim() && {
                                    postal_code: item.zip.trim(),
                                  }),
                                  ...(item?.city?.trim() && {
                                    city: item.city.trim(),
                                  }),
                                },
                                package: pkg,
                              },
                            }),
                          );
                        }
                      }}
                    >
                      <p className="font-medium text-[13px] text-text-primary">
                        {item.firstName} {item.lastName}
                      </p>
                      <p className=" text-text-primary text-[13px]">
                        {item.companyName} {item.phone}
                      </p>
                      <p className=" text-text-primary text-[13px]">
                        {item.addressLine1} / {item.addressLine2}
                      </p>
                      <p className="text-[13px] text-text-primary">
                        {item.city}, {item.state} {item.zip} / {item.country}
                      </p>
                      <p className="text-[13px] text-text-primary"></p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        {isMultiAddress && <AddressWarnings warnings={addressWarnings} />}
        {isMultiAddress ? (
          <MultiAddressShipping
            cart={cart}
            shippingExpectationMessage={shippingExpectationMessage}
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
                      className="text-[13px] font-medium mb-2 text-text-secondary"
                    >
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <Input
                      id="firstName"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-line ${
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
                      className="text-[13px] font-medium mb-2 text-text-secondary"
                    >
                      Last Name <span className="text-red-500">*</span>
                    </label>
                    <Input
                      id="lastName"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-line ${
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
                    className="text-[13px] font-medium mb-2 text-text-secondary"
                  >
                    Company Name <span>(Optional)</span>
                  </label>
                  <Input
                    id="company"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line"
                    {...register("company")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="phone"
                    className="text-[13px] font-medium mb-2 text-text-secondary"
                  >
                    Phone Number <span>(Optional)</span>
                  </label>
                  <Input
                    id="phone"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line"
                    {...register("phone")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="address1"
                    className="text-[13px] font-medium mb-2 text-text-secondary"
                  >
                    Address Line 1 <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="address1"
                    type="text"
                    className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line ${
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
                    className="text-[13px] font-medium mb-2 text-text-secondary"
                  >
                    Address Line 2 <span>(Optional)</span>
                  </label>
                  <Input
                    id="address2"
                    type="text"
                    className="w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line"
                    {...register("address2")}
                  />
                </div>

                <div className="flex flex-col mt-4">
                  <label
                    htmlFor="city"
                    className="text-[13px] font-medium mb-2 text-text-secondary"
                  >
                    City <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="city"
                    type="text"
                    className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line ${errors.city ? "border-red-500" : ""}`}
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
                    className="text-[13px] font-medium mb-2 text-text-secondary"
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
                          // The dropdown sends "" by itself when the value is
                          // set before its options load: not a choice, and it
                          // would wipe the restored country and state
                          if (!val) return;
                          field.onChange(val);
                          // The old country's state, ZIP and rates don't apply
                          setValue("state", "");
                          setValue("zip", "");
                          clearErrors(["state", "zip"]);
                          dispatch(resetShippingRates());
                        }}
                        // onValueChange={field.onChange}
                        value={field.value}
                      >
                        <SelectTrigger
                          id="country"
                          className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line ${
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
                      className="text-[13px] font-medium mb-2 text-text-secondary flex items-baseline"
                    >
                      <span className="">State/Province</span>
                      {requiresState ? (
                        <span className="text-red-500 ml-1">*</span>
                      ) : (
                        <span className="shrink-0 ml-1">(Optional)</span>
                      )}
                    </label>
                    {stateList.length > 0 && requiresState ? (
                      <Controller
                        name="state"
                        disabled={!country?.trim()}
                        control={control}
                        rules={stateRules}
                        render={({ field }) => (
                          <StateSelect
                            ref={field.ref}
                            id="state"
                            name={field.name}
                            value={field.value}
                            onChange={(val) => {
                              field.onChange(val);
                              clearErrors("state");
                            }}
                            onBlur={field.onBlur}
                            disabled={field.disabled}
                            states={stateList}
                            hasError={!!errors.state}
                          />
                        )}
                      />
                    ) : (
                      <Input
                        id="state"
                        type="text"
                        className={`w-full max-w-full! h-[45px] text-[13px]! bg-white rounded-[4px] border-line ${
                          errors.state ? "border-red-500" : ""
                        }`}
                        {...register("state", {
                          ...stateRules,
                          onChange: () => clearErrors("state"),
                        })}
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
                      className="mb-2 flex items-baseline justify-between gap-2 text-[13px] text-text-secondary"
                    >
                      <span>
                        Postal Code{" "}
                        {hasPostalCodes ? (
                          <span className="text-red-500">*</span>
                        ) : (
                          <span>(Optional)</span>
                        )}
                      </span>
                    </label>
                    <Input
                      id="zip"
                      type="text"
                      className={`w-full h-[45px] max-w-full! text-[13px]! bg-white rounded-[4px] border-line ${
                        errors.zip ? "border-red-500" : ""
                      }`}
                      {...register("zip", {
                        validate: (value) =>
                          !hasPostalCodes ||
                          !!value?.trim() ||
                          "Postal code is required",
                        onChange: () => clearErrors("zip"),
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
                      className="text-[13px] text-text-primary"
                    >
                      Save this address in my address book.
                    </label>
                  </div>
                )}
              </>
            )}
            <AddressWarnings warnings={addressWarnings} />
            <div className="flex items-center gap-2 mt-4">
              <input
                type="checkbox"
                id="billingSame"
                {...register("billingSame")}
                className="w-4 h-4 accent-confirmation"
              />
              <label
                htmlFor="billingSame"
                className="text-[13px] text-text-secondary"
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
                errors.shippingMethod ? "text-red-500" : "text-text-secondary",
              )}
            >
              Shipping Method
            </h3>
            {shippingExpectationMessage && (
              <p className="mb-3 text-[13px] leading-[19.5px] text-text-subtle">
                {shippingExpectationMessage}
              </p>
            )}

            {!isShippingComplete && (
              <p className="text-sm text-amber-600 mb-3 bg-amber-50 p-3 rounded border border-amber-200">
                Please complete all required shipping address fields to select a
                shipping method.
              </p>
            )}
            {shippingError && (
              <p className="text-[12px] text-red-500 mb-3">{shippingError}</p>
            )}

            {(ratesLoader || shippingRates?.length > 0) && (
              <div className="border border-card-border rounded-[4px] overflow-hidden divide-y divide-line">
                {ratesLoader
                  ? // Skeleton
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
                  : shippingRates?.map((rate, i) => {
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
                            <div className="min-w-0 text-[15px] leading-[1.5] text-text-secondary">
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
                            <span className="text-[15px] text-text-secondary shrink-0">
                              {formatRate(rate)}
                            </span>
                          </div>
                        </label>
                      );
                    })}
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
              className="text-[15px] font-medium mb-2 text-text-secondary"
            >
              Order Comments
            </label>
            <textarea
              id="orderComment"
              rows={4}
              className="w-full border border-line rounded-[4px] p-3 text-[13px]! resize-none max-h-[45px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-300 focus-visible:border-orange-500"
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
