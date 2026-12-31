"use client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import LineDetails from "@/app/components/Cart/LineDetails";
import { imageAltOf } from "@/utils/product";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFormatRate } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { getBaseCurrency } from "@/lib/money";
import {
  addDestination as addDestinationAction,
  removeDestination as removeDestinationAction,
  setCompletedDestinations,
  setDestinations,
  setDestRatesLoading,
  setDestShippingRate,
  setOrderComment,
  toggleShowItems,
  updateDestinationAddress,
  updateDestinationShippingMethod,
} from "@/redux/slices/multiAddressSlice";
import { fetchShippingRates } from "@/redux/slices/shippingSlice";
import {
  useShippingCountries,
  useShippingStates,
} from "@/hooks/useShippingLocations";
import { CheckCircle2, ChevronDown, ChevronUp, Info, X } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { HiPencil } from "react-icons/hi2";
import { destinationProducts } from "@/hooks/useDestinationRates";
import { useInventorySettings } from "@/hooks/useInventorySettings";
import { destinationBackordered, type StockPosition } from "@/utils/stock";

interface CartItem {
  id: string | number;
  name: string;
  quantity: number;
  price: number;
  stockPosition?: StockPosition | null;
  image?: { url?: string; path?: string }[];
}
interface ShippingRate {
  method_id: string;
  service_type: string;
  service_name: string;
  display_name: string;
  total_charge: number;
  currency?: string; // API rates: quoted currency; frontend-built: store default
  is_fedex: boolean;
}
interface AddressData {
  firstName: string;
  lastName: string;
  company: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  country: string;
  zip: string;
}
interface Destination {
  id: string;
  address: AddressData | null;
  allocatedItems: string[];
  selectedShippingMethod: string;
  showItems: boolean;
}
interface MultiAddressShippingProps {
  cart: CartItem[];
  // When backordered items ship; null when nothing is backordered
  shippingExpectationMessage?: string | null;
  shippingRates: ShippingRate[];
  onComplete: (destinations: Destination[]) => void;
  onSingleAddress: () => void;
  onContinue: () => void;
}

const emptyAddress: AddressData = {
  firstName: "",
  lastName: "",
  company: "",
  phone: "",
  address1: "",
  address2: "",
  city: "",
  state: "",
  country: "",
  zip: "",
};

const AddressModal: React.FC<{
  open: boolean;
  value: AddressData;
  onChange: (v: AddressData) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({ open, value, onChange, onSave, onClose }) => {
  const [errors, setErrors] = useState<Record<string, string>>({}); // ✅ add

  // Only where the store ships, from the shipping API (same lists as the
  // single-address form): GET web/shipping/countries and
  // GET web/shipping/states?country=
  const { countries: countryList, loading: countriesLoading } =
    useShippingCountries();
  const {
    states: stateList,
    loading: statesLoading,
    requiresState,
    hasPostalCodes,
  } = useShippingStates(value.country);

  // ✅ add
  const handleSave = () => {
    const e: Record<string, string> = {};
    if (!value.firstName.trim()) e.firstName = "First name is required";
    if (!value.lastName.trim()) e.lastName = "Last name is required";
    if (!value.address1.trim()) e.address1 = "Address is required";
    if (!value.country.trim()) e.country = "Country is required";
    if (!value.city.trim()) e.city = "City is required";
    // State and ZIP: only where the country needs them
    if (requiresState && !value.state.trim()) e.state = "State is required";
    if (hasPostalCodes && !value.zip.trim()) e.zip = "Zip code is required";
    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }
    setErrors({});
    onSave();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="border-none outline-none sm:max-w-[680px] max-h-[80vh] flex flex-col overflow-hidden bg-white py-[21px]! px-[24px]!">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-[18px] mb-[21px] font-normal text-left text-text-secondary">
            Add Address
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2 flex-1 min-h-0 overflow-y-auto pr-2 -mr-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="destination-first-name" className="text-[13px] text-gray-700 mb-1 block">
                First Name <span className="text-red-500">*</span>
              </label>
              <Input
                id="destination-first-name"
                value={value.firstName}
                onChange={(e) => {
                  onChange({ ...value, firstName: e.target.value });
                  setErrors((p) => ({ ...p, firstName: "" }));
                }}
                className={`h-[42px] bg-white ${errors.firstName ? "border-red-500" : ""}`}
              />
              {errors.firstName && (
                <p className="text-xs text-red-500 mt-1">{errors.firstName}</p>
              )}
            </div>
            <div>
              <label htmlFor="destination-last-name" className="text-[13px] text-gray-700 mb-1 block">
                Last Name <span className="text-red-500">*</span>
              </label>
              <Input
                id="destination-last-name"
                value={value.lastName}
                onChange={(e) => {
                  onChange({ ...value, lastName: e.target.value });
                  setErrors((p) => ({ ...p, lastName: "" }));
                }}
                className={`h-[42px] bg-white ${errors.lastName ? "border-red-500" : ""}`}
              />
              {errors.lastName && (
                <p className="text-xs text-red-500 mt-1">{errors.lastName}</p>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="destination-company" className="text-[13px] text-gray-700 mb-1 block">
              Company Name <span>(Optional)</span>
            </label>
            <Input
              id="destination-company"
              value={value.company}
              onChange={(e) => onChange({ ...value, company: e.target.value })}
              className="h-[42px] bg-white max-w-full"
            />
          </div>
          <div>
            <label htmlFor="destination-phone" className="text-[13px] text-gray-700 mb-1 block">
              Phone Number <span>(Optional)</span>
            </label>
            <Input
              id="destination-phone"
              value={value.phone}
              onChange={(e) => onChange({ ...value, phone: e.target.value })}
              className="h-[42px] bg-white max-w-full"
            />
          </div>
          <div>
            <label htmlFor="destination-address1" className="text-[13px] text-gray-700 mb-1 block">
              Address Line 1 <span className="text-red-500">*</span>
            </label>
            <Input
              id="destination-address1"
              value={value.address1}
              onChange={(e) => {
                onChange({ ...value, address1: e.target.value });
                setErrors((p) => ({ ...p, address1: "" }));
              }}
              className={`h-[42px] bg-white max-w-full ${errors.address1 ? "border-red-500" : ""}`}
            />
            {errors.address1 && (
              <p className="text-xs text-red-500 mt-1">{errors.address1}</p>
            )}
          </div>
          <div>
            <label htmlFor="destination-address2" className="text-[13px] text-gray-700 mb-1 block">
              Address Line 2 <span>(Optional)</span>
            </label>
            <Input
              id="destination-address2"
              value={value.address2}
              onChange={(e) => onChange({ ...value, address2: e.target.value })}
              className="h-[42px] bg-white max-w-full"
            />
          </div>
          <div>
            <label htmlFor="destination-city" className="text-[13px] text-gray-700 mb-1 block">
              City <span className="text-red-500">*</span>
            </label>
            <Input
              id="destination-city"
              value={value.city}
              onChange={(e) => {
                onChange({ ...value, city: e.target.value });
                setErrors((p) => ({ ...p, city: "" }));
              }}
              className={`h-[42px] bg-white max-w-full ${errors.city ? "border-red-500" : ""}`}
            />
            {errors.city && (
              <p className="text-xs text-red-500 mt-1">{errors.city}</p>
            )}
          </div>
          {/* <div>
                        <label className="text-[16px] text-gray-700 mb-1 block">City</label>
                        <Select value={value.city} onValueChange={(v) => onChange({ ...value, city: v })}>
                            <SelectTrigger className="h-[42px] bg-white max-w-full"><SelectValue placeholder="Select a city" /></SelectTrigger>
                            <SelectContent>{cityList.map((c) => <SelectItem key={c.name} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                        {errors.city && <p className="text-xs text-red-500 mt-1">{errors.city}</p>}

                    </div> */}
          <div>
            <label htmlFor="destination-country" className="text-[13px] text-gray-700 mb-1 block">
              Country <span className="text-red-500">*</span>
            </label>
            <Select
              value={value.country}
              onValueChange={(v) => {
                onChange({
                  ...value,
                  country: v,
                  state: "",
                  city: "",
                  zip: "",
                });
                setErrors((p) => ({ ...p, country: "", state: "", zip: "" }));
              }}
              disabled={countriesLoading}
            >
              <SelectTrigger id="destination-country" className="h-[42px] bg-white max-w-full">
                <SelectValue
                  placeholder={
                    countriesLoading ? "Loading countries…" : "Select a country"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {countryList.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.country && (
              <p className="text-xs text-red-500 mt-1">{errors.country}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="destination-state" className="text-[13px] text-gray-700 mb-1 block">
                State/Province{" "}
                {requiresState ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span>(Optional)</span>
                )}
              </label>
              {/* <label className="text-[13px] text-gray-700 mb-1 flex justify-between"><span>State/Province</span></label> */}
              {statesLoading ? (
                <div className="h-[42px] flex items-center px-3 border rounded-md bg-white text-[13px] text-gray-500">
                  Loading states…
                </div>
              ) : stateList?.length > 0 && requiresState ? (
                <Select
                  value={value.state}
                  onValueChange={(v) => {
                    onChange({ ...value, state: v });
                    setErrors((p) => ({ ...p, state: "" }));
                  }}
                >
                  <SelectTrigger
                    id="destination-state"
                    className={`h-[42px] bg-white ${errors.state ? "border-red-500" : ""}`}
                  >
                    <SelectValue placeholder="Select a state" />
                  </SelectTrigger>
                  <SelectContent>
                    {stateList.map((s) => (
                      <SelectItem key={s.code} value={s.code}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="destination-state"
                  value={value.state}
                  onChange={(e) => {
                    onChange({ ...value, state: e.target.value });
                    setErrors((p) => ({ ...p, state: "" }));
                  }}
                  className={`h-[42px] bg-white max-w-full ${errors.state ? "border-red-500" : ""}`}
                />
              )}
              {errors.state && (
                <p className="text-xs text-red-500 mt-1">{errors.state}</p>
              )}
            </div>
            <div>
              <label htmlFor="destination-zip" className="text-[13px] text-gray-700 mb-1 block">
                Postal Code{" "}
                {hasPostalCodes ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span>(Optional)</span>
                )}
              </label>
              <Input
                id="destination-zip"
                value={value.zip}
                onChange={(e) => onChange({ ...value, zip: e.target.value })}
                className="h-[42px] bg-white"
              />
              {errors.zip && (
                <p className="text-xs text-red-500 mt-1">{errors.zip}</p>
              )}
            </div>
          </div>
          <div className="flex gap-4 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-[42px] px-[29.25px] text-[13px] uppercase"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="font-button h-[42px] px-[29.25px] uppercase bg-brand-primary text-[13px] text-text-on-brand rounded-sm "
            >
              Save Address
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
const AllocateModal: React.FC<{
  open: boolean;
  cart: CartItem[];
  destinations: Destination[];
  currentDestId: string;
  onAllocate: (allocations: { itemId: string | number; qty: number }[]) => void;
  onClose: () => void;
}> = ({ open, cart, destinations, currentDestId, onAllocate, onClose }) => {
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!open) return;
    const dest = destinations.find((d) => d.id === currentDestId);
    const init: Record<string, number> = {};
    cart.forEach((item) => {
      init[String(item.id)] =
        dest?.allocatedItems.filter((s) => s.split("-")[0] === String(item.id))
          .length || 0;
    });
    setQuantities(init);
  }, [open, currentDestId, destinations]);

  const getLeft = (itemId: string | number) => {
    const item = cart.find((c) => c.id === itemId);
    if (!item) return 0;
    const elsewhereSlots = new Set<string>();
    destinations
      .filter((d) => d.id !== currentDestId)
      .forEach((d) => {
        d.allocatedItems
          .filter((s) => s.split("-")[0] === String(itemId))
          .forEach((s) => elsewhereSlots.add(s));
      });
    return item.quantity - elsewhereSlots.size;
  };

  const totalLeft = cart.reduce((sum, item) => sum + getLeft(item.id), 0);
  // Left to allocate 1 or more (this address's own units included)
  const allocatableItems = cart.filter((item) => getLeft(item.id) > 0);
  const destIndex = destinations.findIndex((d) => d.id === currentDestId);
  const currentDest = destinations.find((d) => d.id === currentDestId);
  const anySelected = Object.values(quantities).some((q) => q > 0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="border-none outline-none sm:max-w-[680px] max-h-[80vh] flex flex-col gap-0 overflow-hidden bg-white p-0 rounded-[6px] shadow-[0_2px_12px_0_rgba(153,153,153,0.4)]">
        <div className="shrink-0 px-[24px] pt-[22px] pb-[13px]">
          <h2 className="text-[18px] leading-[22.5px] font-normal text-left text-text-secondary">
            Destination #{destIndex + 1}
          </h2>
          {currentDest?.address && (
            <p className="text-[13px] leading-[16.25px] font-semibold text-text-dark mt-[13px]">
              {currentDest.address.firstName} {currentDest.address.lastName},{" "}
              {currentDest.address.address1},{" "}
              {currentDest.address.city && `${currentDest.address.city}, `}
              {currentDest.address.state && `${currentDest.address.state}, `}
              {currentDest.address.country}
              {currentDest.address.zip && `, ${currentDest.address.zip}`}
            </p>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-[24px] pt-[22px]">
          <div className="flex justify-between items-center mb-[13px]">
            <span className="text-[13px] leading-[19.5px] text-text-secondary">
              {totalLeft} item{totalLeft !== 1 ? "s" : ""} left to allocate
            </span>
            <div className="flex gap-[20px]">
              <button
                type="button"
                onClick={() => {
                  const c: Record<string, number> = {};
                  cart.forEach((i) => {
                    c[String(i.id)] = 0;
                  });
                  setQuantities(c);
                }}
                className="text-[13px] leading-[19.5px] text-text-secondary hover:text-confirmation"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => {
                  const a: Record<string, number> = {};
                  cart.forEach((i) => {
                    a[String(i.id)] = getLeft(i.id);
                  });
                  setQuantities(a);
                }}
                className="text-[13px] leading-[19.5px] text-text-secondary hover:text-confirmation"
              >
                Select all items left
              </button>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_90px_95px] min-[551px]:grid-cols-[1fr_154px_154px] border-y border-slate-line text-[13px] leading-[19.5px] font-semibold text-text-secondary">
            <div className="p-[13px]">Item</div>
            <div className="p-[13px] text-right">Left to allocate</div>
            <div className="p-[13px] text-right">Quantity</div>
          </div>
          {/* Only items this address can still take: one fully allocated to
              other addresses has nothing left here, so it isn't listed */}
          {allocatableItems.length === 0 && (
            <p className="p-[13px] text-[13px] text-text-subtle border-b border-slate-line">
              All items are allocated to other destinations.
            </p>
          )}
          {allocatableItems.map((item) => {
            const left = getLeft(item.id);
            const qty = quantities[String(item.id)] ?? 0;
            const img = item.image?.[0]?.path || item.image?.[0]?.url || "";

            return (
              <div
                key={String(item.id)}
                className="grid grid-cols-[1fr_90px_95px] min-[551px]:grid-cols-[1fr_154px_154px] border-b border-slate-line items-center"
              >
                <div className="p-[13px] flex items-center gap-[13px]">
                  {img ? (
                    <img
                      src={img}
                      alt={imageAltOf(item.image?.[0], item.name)}
                      className="w-[47px] h-[39px] object-contain flex-shrink-0"
                    />
                  ) : (
                    <div className="w-[47px] h-[39px] bg-gray-100 flex-shrink-0" />
                  )}
                  <span className="text-[13px] leading-[19.5px] font-medium text-slate">
                    {item.name}
                    <LineDetails item={item} />
                  </span>
                </div>
                <div className="p-[13px] text-right text-[13px] text-text-secondary">
                  {left}
                </div>
                <div className="p-[13px] flex justify-end">
                  <input
                    aria-label={`Quantity of ${item.name} for this destination`}
                    type="number"
                    min={0}
                    max={left}
                    value={qty}
                    onChange={(e) => {
                      const v = Math.min(
                        Math.max(0, parseInt(e.target.value) || 0),
                        left,
                      );
                      setQuantities((prev) => ({
                        ...prev,
                        [String(item.id)]: v,
                      }));
                    }}
                    className="w-[77px] h-[45px] border border-line rounded-[4px] text-right px-[10px] text-[13px] text-text-secondary"
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="shrink-0 flex justify-end items-center gap-[13px] px-[24px] py-[22px]">
          <button
            type="button"
            onClick={onClose}
            className="h-[42px] px-[29.25px] text-[13px] uppercase text-text-secondary rounded-[3px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onAllocate(
                cart.map((item) => ({
                  itemId: item.id,
                  qty: quantities[String(item.id)] || 0,
                })),
              );
              onClose();
            }}
            className={`h-[42px] px-[29.25px] text-[13px] uppercase rounded-[3px] text-white ${
              anySelected ? "bg-brand-orange-alt" : "bg-border-light"
            }`}
          >
            Allocate
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
const MultiAddressShipping = ({
  cart,
  shippingExpectationMessage,
  shippingRates,
  onComplete,
  globalShippingRates,
  onSingleAddress,
  onContinue,
}: any) => {
  const dispatch = useAppDispatch();
  const formatRate = useFormatRate();

  // ✅ Redux state
  const { destinations, orderComment } = useAppSelector(
    (state) => state.multiAddress,
  );

  // ✅ Local UI state only (modal controls)
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [allocateModalOpen, setAllocateModalOpen] = useState(false);
  const [editingDestId, setEditingDestId] = useState<string | null>(null);
  const [editingAddress, setEditingAddress] =
    useState<AddressData>(emptyAddress);
  const [destShippingRates, setDestShippingRates] = useState<
    Record<string, any[]>
  >({});
  // In redux (not local state) so checkout can show a loader and block
  // payment while any destination is being re-quoted
  const destRatesLoading = useAppSelector(
    (state) => state.multiAddress.destRatesLoading,
  );
  // Each address's last quote, kept across remounts of this step
  const reduxDestShippingRates = useAppSelector(
    (state) => state.multiAddress.destShippingRates,
  );

  const inventorySettings = useInventorySettings();

  const unallocatedCount = useMemo(() => {
    const allocatedPerItem: Record<string, Set<string>> = {};
    destinations.forEach((d) => {
      d.allocatedItems.forEach((slot) => {
        const itemId = slot.split("-")[0];
        if (!allocatedPerItem[itemId]) allocatedPerItem[itemId] = new Set();
        allocatedPerItem[itemId].add(slot);
      });
    });
    return cart.reduce((sum: any, item: any) => {
      const allocated = allocatedPerItem[String(item.id)]?.size || 0;
      return sum + Math.max(item.quantity - allocated, 0);
    }, 0);
  }, [destinations, cart]);
  // allocatedItems: pass it when it was just changed (the store's copy in
  // this render is still the old one)
  const fetchRatesForDest = async (
    destId: string,
    address: AddressData,
    allocatedItems?: string[],
  ) => {
    if (!address.country || !address.city) return;

    dispatch(setDestRatesLoading({ destId, loading: true }));

    try {
      // Quoted for this address's own items (each address is priced on its
      // own, so its rates depend on what goes there)
      const dest = destinations.find((d) => d.id === destId);
      const products = destinationProducts(
        allocatedItems ?? dest?.allocatedItems,
      );

      const res = await dispatch(
        fetchShippingRates({
          data: {
            destination: {
              country_code: address.country,
              city: address.city,
              state: address.state || "",
              postal_code: address.zip || "",
            },
            products,
          },
        }),
      ).unwrap();

      // get-shipping-rates answers { data: { rates: { rates: [...] } } }
      // (the same path shippingSlice reads)
      const list =
        res?.data?.rates?.rates ?? res?.rates?.rates ?? res?.rates ?? [];
      const rates = Array.isArray(list) ? list : [];

      // ✅ Store rates per destination
      setDestShippingRates((prev) => ({ ...prev, [destId]: rates }));

      // ✅ Redux dispatch karo — local setState nahi
      dispatch(setDestShippingRate({ destId, rates }));

      // A method picked earlier (or from a saved quote) that this address's
      // quote doesn't offer: the shopper picks again, it's never charged
      const picked = dest?.selectedShippingMethod;
      if (picked && !rates.some((r: any) => r?.service_type === picked)) {
        dispatch(updateDestinationShippingMethod({ destId, method: "" }));
      }
    } catch (err) {
      console.error("Failed to fetch rates for dest:", destId, err);
      // No rates for this address (e.g. no shipping zone): none to pick
      setDestShippingRates((prev) => ({ ...prev, [destId]: [] }));
      dispatch(setDestShippingRate({ destId, rates: [] }));
    } finally {
      dispatch(setDestRatesLoading({ destId, loading: false }));
    }
  };
  const canContinue = useMemo(
    () =>
      unallocatedCount === 0 &&
      destinations.every(
        (d) =>
          d.address && d.allocatedItems.length > 0 && d.selectedShippingMethod,
      ),
    [unallocatedCount, destinations],
  );

  const openAddressModal = (destId: string, existing?: AddressData) => {
    setEditingDestId(destId);
    setEditingAddress(existing ? { ...existing } : { ...emptyAddress });
    setAddressModalOpen(true);
  };

  const saveAddress = () => {
    if (!editingDestId) return;
    dispatch(
      updateDestinationAddress({
        destId: editingDestId,
        address: editingAddress,
      }),
    );
    fetchRatesForDest(editingDestId, editingAddress);
    setAddressModalOpen(false);
    setEditingDestId(null);
  };

  const handleAddDestination = () => {
    const newId = `dest-${Date.now()}`;
    dispatch(
      addDestinationAction({
        id: newId,
        address: null,
        allocatedItems: [],
        selectedShippingMethod: "",
        showItems: true,
      }),
    );
    openAddressModal(newId);
  };
  // This address's own quote. Never another address's rates or made-up
  // ones: the backend prices each address on its own and would refuse them.
  const getActiveRates = (destId: string): any[] =>
    destShippingRates[destId] ?? reduxDestShippingRates[destId] ?? [];
  const handleRemoveDestination = (destId: string) => {
    dispatch(removeDestinationAction(destId));
  };

  const allocateItems = (
    allocations: { itemId: string | number; qty: number }[],
  ) => {
    if (!editingDestId) return;
    const updatedDestinations = destinations.map((d) => {
      if (d.id === editingDestId) {
        const withoutThese = d.allocatedItems.filter(
          (slot) =>
            !allocations.some((a) => slot.split("-")[0] === String(a.itemId)),
        );
        const otherSlotCount: Record<string, number> = {};
        destinations.forEach((od) => {
          if (od.id === editingDestId) return;
          od.allocatedItems.forEach((slot) => {
            const id = slot.split("-")[0];
            otherSlotCount[id] = (otherSlotCount[id] || 0) + 1;
          });
        });
        const newSlots = allocations.flatMap(({ itemId, qty }) => {
          const offset = otherSlotCount[String(itemId)] || 0;
          return Array.from(
            { length: qty },
            (_, i) => `${itemId}-${offset + i}`,
          );
        });
        return { ...d, allocatedItems: [...withoutThese, ...newSlots] };
      }
      return d;
    });
    dispatch(setDestinations(updatedDestinations));
    // Its rates depend on its items: quote them again for the new ones
    const edited = updatedDestinations.find((d) => d.id === editingDestId);
    if (edited?.address)
      fetchRatesForDest(edited.id, edited.address, edited.allocatedItems);
  };

  const getGrouped = (slots: string[]) => {
    const map: Record<string, number> = {};
    slots.forEach((s) => {
      const id = s.split("-")[0];
      map[id] = (map[id] || 0) + 1;
    });
    return map;
  };

  const defaultRates: ShippingRate[] = [
    {
      method_id: "own",
      service_type: "own",
      service_name: "",
      display_name:
        "Ship on my own/company shipping account (mention shipping account on order comments)",
      total_charge: 0,
      currency: getBaseCurrency(),
      is_fedex: false,
    },
    {
      method_id: "flat",
      service_type: "flat",
      service_name: "",
      display_name: "Flat Rate for under 10 LBS*",
      total_charge: 10,
      currency: getBaseCurrency(),
      is_fedex: false,
    },
  ];
  const activeRates = shippingRates?.length > 0 ? shippingRates : defaultRates;
  const lastDest = destinations[destinations.length - 1];
  const lastDestComplete = !!(
    lastDest?.address &&
    lastDest?.allocatedItems.length > 0 &&
    lastDest?.selectedShippingMethod
  );
  useEffect(() => {
    destinations.forEach((dest) => {
      if (dest.address && !destShippingRates[dest.id]) {
        // Rates nahi hain — re-fetch karo
        fetchRatesForDest(dest.id, dest.address);
      }
    });
  }, []);

  // Currency switched: carrier quotes are in the previous currency, so
  // re-quote every destination (skips the first render — handled above)
  const selectedCurrency = useAppSelector(
    (state) => state.currency.selectedCurrency,
  );
  const quotedCurrencyRef = useRef(selectedCurrency);
  useEffect(() => {
    if (quotedCurrencyRef.current === selectedCurrency) return;
    quotedCurrencyRef.current = selectedCurrency;
    destinations.forEach((dest) => {
      if (dest.address) fetchRatesForDest(dest.id, dest.address);
    });
  }, [selectedCurrency]);

  return (
    <div className="space-y-[13px]">
      {shippingExpectationMessage && (
        <p className="text-[13px] leading-[19.5px] text-text-subtle">
          {shippingExpectationMessage}
        </p>
      )}
      {/* Allocation status */}
      {unallocatedCount > 0 ? (
        <div className="flex items-center gap-[10px] bg-surface-muted rounded-[4px] px-[19.5px] py-[13px] text-[13px] leading-[19.5px] text-text-secondary">
          <Info size={20} className="text-white fill-icon-gray flex-shrink-0" />
          <span>
            {unallocatedCount} item{unallocatedCount > 1 ? "s" : ""} left to
            allocate
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-[10px] bg-success-tint-soft rounded-[4px] px-[19.5px] py-[13px] text-[13px] leading-[19.5px] text-success-dark">
          <CheckCircle2
            size={20}
            className="text-white fill-success-dark flex-shrink-0"
          />
          <span>All items are allocated.</span>
        </div>
      )}

      {/* Destinations */}
      {destinations.map((dest, index) => {
        const grouped = getGrouped(dest.allocatedItems);
        const totalAllocatedSlots = dest.allocatedItems.length;
        const activeRates = getActiveRates(dest.id); // ✅ per dest rates
        const isLoadingRates = destRatesLoading[dest.id];
        return (
          <div
            key={dest.id}
            className="border border-slate-line rounded-[4px] p-[13px]"
          >
            <div className="flex items-center justify-between mb-[19.5px]">
              <h4 className="text-[16.25px] leading-[20.3px] font-bold text-text-dark">
                Destination #{index + 1}
              </h4>
              <button
                type="button"
                onClick={() =>
                  destinations.length > 1
                    ? handleRemoveDestination(dest.id)
                    : dispatch(
                        setDestinations([
                          {
                            id: dest.id,
                            address: null,
                            allocatedItems: [],
                            selectedShippingMethod: "",
                            showItems: true,
                          },
                        ]),
                      )
                }
                className="relative tap-area text-text-disabled hover:text-text-secondary"
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-[19.5px]">
              {dest.address ? (
                <div className="flex items-start gap-[13px]">
                  <p className="text-[13px] leading-[19.5px] text-text-secondary">
                    {dest.address.firstName} {dest.address.lastName},{" "}
                    {dest.address.address1},{" "}
                    {dest.address.city && `${dest.address.city}, `}
                    {dest.address.state && `${dest.address.state}, `}
                    {dest.address.country}
                    {dest.address.zip && `, ${dest.address.zip}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddressModal(dest.id, dest.address!)}
                    className="text-text-disabled fill-text-disabled shrink-0"
                  >
                    <HiPencil size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <span className="text-[13px] leading-[19.5px] font-bold text-text-dark">
                    No shipping address entered
                  </span>
                  <button
                    type="button"
                    onClick={() => openAddressModal(dest.id)}
                    className="text-[13px] leading-[19.5px] hover:text-brand-orange-alt"
                  >
                    Enter shipping address
                  </button>
                </div>
              )}

              {dest.address && (
                <>
                  {totalAllocatedSlots > 0 ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-[16px]">
                          <span className="text-[13px] leading-[19.5px] font-bold text-text-dark">
                            {totalAllocatedSlots} item
                            {totalAllocatedSlots > 1 ? "s" : ""} allocated
                          </span>
                          <button
                            type="button"
                            onClick={() => dispatch(toggleShowItems(dest.id))}
                            className="flex items-center gap-[4px] text-[13px] leading-[19.5px] text-text-secondary hover:text-brand-orange-alt"
                          >
                            {dest.showItems ? "Hide items" : "Show items"}
                            {dest.showItems ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDestId(dest.id);
                            setAllocateModalOpen(true);
                          }}
                          className="text-[13px] leading-[19.5px] hover:text-brand-orange-alt"
                        >
                          Reallocate items
                        </button>
                      </div>
                      {dest.showItems && (
                        <div className="mt-[13px] space-y-[3px]">
                          {Object.entries(grouped).map(([itemId, count]) => {
                            const item = cart.find(
                              (c: any) => String(c.id) === itemId,
                            );
                            const before = destinations
                              .slice(0, index)
                              .reduce(
                                (sum, d) =>
                                  sum +
                                  (getGrouped(d.allocatedItems)[itemId] || 0),
                                0,
                              );
                            const backordered =
                              inventorySettings?.showQuantityOnBackorder
                                ? destinationBackordered(
                                    item?.stockPosition,
                                    count,
                                    before,
                                  )
                                : 0;
                            return item ? (
                              <p
                                key={itemId}
                                className="text-[13px] leading-[19.5px] text-text-secondary"
                              >
                                {count} x {item.name}
                                {backordered > 0 && (
                                  <span className="text-text-subtle">
                                    {" "}
                                    ({backordered} will be backordered)
                                  </span>
                                )}
                              </p>
                            ) : null;
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <span className="text-[13px] leading-[19.5px] font-bold text-text-dark">
                        No item allocated
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDestId(dest.id);
                          setAllocateModalOpen(true);
                        }}
                        className="text-[13px] leading-[19.5px] text-brand-orange-alt"
                      >
                        Allocate items
                      </button>
                    </div>
                  )}

                  {totalAllocatedSlots > 0 && (
                    <div>
                      <h5 className="text-[13px] leading-[19.5px] font-bold text-text-dark mb-[9.75px]">
                        Shipping Method
                      </h5>
                      {/* <div className="space-y-2">
                                                {activeRates.map((rate: any) => (
                                                    <label key={rate.service_type} className="flex items-center gap-2 text-[16px] text-gray-700 cursor-pointer">
                                                        <input type="radio" name={`shipping-${dest.id}`} value={rate.service_type}
                                                            checked={dest.selectedShippingMethod === rate.service_type}
                                                            onChange={() => dispatch(updateDestinationShippingMethod({ destId: dest.id, method: rate.service_type }))}
                                                            className="accent-blue-600" />
                                                        <span>{rate.display_name} — {formatRate(rate)}</span>
                                                    </label>
                                                ))}
                                            </div> */}
                      {isLoadingRates ? (
                        <div className="space-y-2">
                          {[1, 2].map((i) => (
                            <div
                              key={i}
                              className="flex items-center gap-3 animate-pulse"
                            >
                              <div className="w-4 h-4 bg-gray-200 rounded-full" />
                              <div className="h-4 bg-gray-200 rounded w-3/4" />
                              <div className="h-4 bg-gray-200 rounded w-12 ml-auto" />
                            </div>
                          ))}
                        </div>
                      ) : activeRates.length === 0 ? (
                        <p className="text-[13px] text-danger-dark">
                          No shipping methods are available for this address.
                          Please check the address or choose another one.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {activeRates.map((rate: any) => {
                            // const shown = shippingRate.showHandlingFeeSeparately
                            //   ? shippingRate.shippingCharge
                            //   : (shippingRate.total_charge ??
                            //     shippingRate.totalCharge);
                            // const rate = {
                            //   ...shippingRate,
                            //   total_charge: shown,
                            //   totalCharge: shown,
                            // };
                            return (
                              <label
                                key={rate.service_type}
                                className="flex items-center gap-2 text-[13px] text-text-secondary cursor-pointer"
                              >
                                <input
                                  type="radio"
                                  name={`shipping-${dest.id}`}
                                  value={rate.service_type}
                                  checked={
                                    dest.selectedShippingMethod ===
                                    rate.service_type
                                  }
                                  onChange={() =>
                                    dispatch(
                                      updateDestinationShippingMethod({
                                        destId: dest.id,
                                        method: rate.service_type,
                                      }),
                                    )
                                  }
                                  className="accent-brand-orange-alt"
                                />
                                <span className="flex-1 items-center text-[13px] leading-[19.5px] font-normal">
                                  {/* e.g. "FedEx (FedEx Ground®)", "Flat rate" */}
                                  {rate.display_name ||
                                    rate.displayName ||
                                    rate.service_name}
                                </span>
                                <span className="text-[13px] font-medium text-text-dark">
                                  {Number(rate.total_charge) === 0
                                    ? "Free"
                                    : formatRate(rate)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}

      {unallocatedCount > 0 && (
        <button
          type="button"
          disabled={!lastDestComplete}
          onClick={handleAddDestination}
          className="rounded-sm border border-gray-300 hover:border-red-600 transition-colors bg-white text-slate text-[13px] font-normal px-[29.25px] py-[13px] uppercase"
        >
          ADD NEW DESTINATION
        </button>
      )}
      {!lastDestComplete && destinations.length > 0 && (
        <p className="text-[13px] text-red-500 flex items-center gap-1">
          Please complete the address, item allocation, and method selection for
          Destination #{destinations.length}.
        </p>
      )}
      <div className="flex flex-col">
        <label htmlFor="destination-order-comments" className="text-[16px] font-medium text-gray-700 mb-1">
          Order Comments
        </label>
        <textarea
          id="destination-order-comments"
          rows={2}
          value={orderComment}
          onChange={(e) => dispatch(setOrderComment(e.target.value))}
          className="w-full border border-line rounded-[4px] p-3 !text-[13px] resize-none max-h-[45px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-300 focus-visible:border-orange-500"
        />
      </div>

      <button
        type="button"
        onClick={() => {
          if (canContinue) {
            dispatch(setCompletedDestinations(destinations));
            //  onComplete(destinations);
            onComplete(destinations, destShippingRates);
            onContinue();
          }
        }}
        disabled={!canContinue}
        className={`h-[43px] px-[29.25px] rounded-sm text-[13px] font-medium uppercase ${canContinue ? "bg-brand-primary text-white cursor-pointer hover:bg-confirmation-hover-light" : "bg-line text-white cursor-not-allowed"}`}
      >
        CONTINUE
      </button>

      <AddressModal
        open={addressModalOpen}
        value={editingAddress}
        onChange={setEditingAddress}
        onSave={saveAddress}
        onClose={() => {
          setAddressModalOpen(false);
          setEditingDestId(null);
        }}
      />
      <AllocateModal
        open={allocateModalOpen}
        cart={cart}
        destinations={destinations}
        currentDestId={editingDestId || ""}
        onAllocate={allocateItems}
        onClose={() => {
          setAllocateModalOpen(false);
          setEditingDestId(null);
        }}
      />
    </div>
  );
};

export default MultiAddressShipping;
