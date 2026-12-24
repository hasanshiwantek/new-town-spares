"use client";
import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "@/components/ui/select";
import {
  UseFormRegister,
  FieldErrors,
  Control,
  Controller,
  UseFormSetValue,
  UseFormClearErrors,
  useWatch,
} from "react-hook-form";
import { useAppSelector, useAppDispatch } from "@/hooks/useReduxHooks";
import { RootState } from "@/redux/store";
import { checkoutFormSave } from "@/redux/slices/shippingSlice";
interface BillingStepProps {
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
  billingInfo?: {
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
  onAddressSelect?: (address: any) => void;
}
const BillingStep: React.FC<BillingStepProps> = ({
  register,
  errors,
  control,
  setValue,
  onContinue,
  countryList,
  stateList,
  requiresState,
  hasPostalCodes,
  rulesReady,
  cityList,
  isActive,
  isCompleted,
  clearErrors,
  onEdit,
  billingInfo,
  onAddressSelect,
}) => {
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isInitialLoad = useRef(true);
  const auth = useAppSelector((state: RootState) => state?.auth);
  const [isOpen, setIsOpen] = useState(false);
  const [addressMode, setAddressMode] = useState<"none" | "selected" | "new">(
    "none",
  );
  const [selectedLabel, setSelectedLabel] = useState<any>(
    "ENTER A NEW ADDRESS",
  );
  const { customerAddresses } = useAppSelector(
    (state: RootState) => state.myaccount,
  );
  const dispatch = useAppDispatch();
  const { saveDetail } = useAppSelector((state) => state.shippingZone);

  const userAddresses = customerAddresses?.map((item: any) => ({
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
  }));

  /////zip required logic here
  const billingCountry = useWatch({
    control,
    name: "billingCountry",
  });

  const billingState = useWatch({ control, name: "billingState" });
  const billingZip = useWatch({ control, name: "billingZip" });
  // validate, not required: "required" also reads the DOM input registered
  // before, i.e. the empty free-text field shown while the states load
  const stateRules = {
    validate: (value: any) =>
      !requiresState || !!value?.trim() || "State/Province is required",
  };

  // A saved address without a state or ZIP its country needs: open the form
  // so the shopper can fill it in
  const missingRegion =
    !!billingCountry &&
    ((requiresState && !billingState?.trim()) ||
      (hasPostalCodes && !billingZip?.trim()));
  useEffect(() => {
    if (addressMode === "selected" && rulesReady && missingRegion)
      setAddressMode("new");
  }, [addressMode, rulesReady, missingRegion]);

  useEffect(() => {
    // Guest user ya jiska koi saved address nahi — direct form dikhao
    // if (!auth?.isAuthenticated) {
    if (!auth?.isAuthenticated || !userAddresses?.length) {
      setAddressMode("new");
    }
  }, [auth?.isAuthenticated, userAddresses]);
  if (
    isCompleted &&
    !isActive &&
    billingInfo?.firstName &&
    billingInfo?.country &&
    (!hasPostalCodes || billingInfo?.zip)
  ) {
    // Show completed state with billing info and edit button
    return (
      <div className="flex items-start justify-between w-full">
        <div className="text-base text-gray-600">
          <p className="font-medium text-[13px] text-text-primary">
            {billingInfo?.firstName} {billingInfo?.lastName}
          </p>
          <p className=" text-text-primary text-[13px]">
            {billingInfo?.company} {billingInfo?.phone}
          </p>
          <p className=" text-text-primary text-[13px]">
            {billingInfo?.address1}{" "}
            {billingInfo?.address2 ? ` / ${billingInfo.address2}` : ""}
          </p>
          <p className="text-[13px] text-text-primary">
            {billingInfo?.city}, {billingInfo?.state} {billingInfo?.zip}{" "}
            {billingInfo?.country ? ` / ${billingInfo.country}` : ""}{" "}
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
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
      <h3 className="text-sm font-medium mb-4 text-gray-700">
        Billing Address
      </h3>
      {auth?.isAuthenticated && userAddresses?.length > 0 && (
        <div className="relative mb-4">
          {/* Trigger */}
          {/* Trigger */}
          <button
            type="button"
            className="w-full  border border-line-field px-3 py-3 text-left text-sm text-text-primary bg-white flex justify-between items-center"
            onClick={() => {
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
                  // setSelectedLabel("ENTER A NEW ADDRESS");
                  // setIsOpen(false);
                  setSelectedLabel("ENTER A NEW ADDRESS");
                  setAddressMode("new"); // ✅ form fields show honge
                  setIsOpen(false);
                  // ✅ existing form fields clear karo
                  // setValue("billingFirstName", "");
                  // setValue("billingLastName", "");
                  // setValue("billingCompany", "");
                  // setValue("billingAddress1", "");
                  // setValue("billingAddress2", "");
                  // setValue("billingCity", "");
                  // setValue("billingCountry", "");
                  // setValue("billingState", "");
                  // setValue("billingZip", "");

                  setValue("firstName", "");
                  setValue("lastName", "");
                  setValue("address1", "");
                  setValue("address2", "");
                  setValue("city", "");
                  setValue("country", "");
                  setValue("state", "");
                  setValue("zip", "");
                }}
              >
                ENTER A NEW ADDRESS
              </div>

              {/* Address options */}
              {userAddresses?.map((item: any, i: number) => (
                <div
                  key={i}
                  className="px-3 py-2 text-sm hover:bg-gray-100 cursor-pointer border-t border-gray-100"
                  onClick={() => {
                    setSelectedLabel(item);
                    setAddressMode("selected");
                    setIsOpen(false);
                    onAddressSelect?.(item);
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
      {(addressMode === "new" || addressMode === "none") && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col">
              <label
                htmlFor="billingFirstName"
                className="text-[13px] font-medium mb-2 text-text-secondary"
              >
                First Name
              </label>
              <Input
                id="billingFirstName"
                type="text"
                className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                  errors.billingFirstName ? "border-red-500" : ""
                }`}
                {...register("billingFirstName", {
                  required: "First name is required",
                })}
              />
              {errors.billingFirstName && (
                <p className="text-sm text-red-500 mt-1">
                  {errors.billingFirstName.message as string}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="billingLastName"
                className="text-[13px] font-medium mb-2 text-text-secondary"
              >
                Last Name
              </label>
              <Input
                id="billingLastName"
                type="text"
                className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                  errors.billingLastName ? "border-red-500" : ""
                }`}
                {...register("billingLastName", {
                  required: "Last name is required",
                })}
              />
              {errors.billingLastName && (
                <p className="text-sm text-red-500 mt-1">
                  {errors.billingLastName.message as string}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingCompany"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              Company Name <span className="text-gray-400">(Optional)</span>
            </label>
            <Input
              id="billingCompany"
              type="text"
              className="w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line"
              {...register("billingCompany")}
            />
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingPhone"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              Phone Number <span className="text-gray-400">(Optional)</span>
            </label>
            <Input
              id="billingPhone"
              type="text"
              className="w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line"
              {...register("billingPhone")}
            />
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingAddress1"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              Address Line 1
            </label>
            <Input
              id="billingAddress1"
              type="text"
              className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                errors.billingAddress1 ? "border-red-500" : ""
              }`}
              {...register("billingAddress1", {
                required: "Address is required",
              })}
            />
            {errors.billingAddress1 && (
              <p className="text-sm text-red-500 mt-1">
                {errors.billingAddress1.message as string}
              </p>
            )}
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingAddress2"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              Address Line 2 <span className="text-gray-400">(Optional)</span>
            </label>
            <Input
              id="billingAddress2"
              type="text"
              className="w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line"
              {...register("billingAddress2")}
            />
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingCity"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              City
            </label>
            <Input
              id="billingCity"
              type="text"
              className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                errors.billingCity ? "border-red-500" : ""
              }`}
              {...register("billingCity", {
                required: "City is required",
              })}
            />
            {errors.billingCity && (
              <p className="text-sm text-red-500 mt-1">
                {errors.billingCity.message as string}
              </p>
            )}
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="billingCountry"
              className="text-[13px] font-medium mb-2 text-text-secondary"
            >
              Country
            </label>
            <Controller
              name="billingCountry"
              control={control}
              rules={{ required: "Country is required" }}
              render={({ field }) => (
                <Select
                  onValueChange={(val) => {
                    // "" comes from the dropdown itself when the value is set
                    // before its options load, never from the shopper
                    if (!val) return;
                    field.onChange(val);
                    // The old country's state and ZIP don't apply
                    setValue("billingState", "");
                    setValue("billingZip", "");
                    clearErrors(["billingState", "billingZip"]);
                  }}
                  value={field.value}
                >
                  <SelectTrigger
                    className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                      errors.billingCountry ? "border-red-500" : ""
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
            {errors.billingCountry && (
              <p className="text-sm text-red-500 mt-1">
                {errors.billingCountry.message as string}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col">
              <label
                htmlFor="billingState"
                className="text-[13px] font-medium mb-2 text-text-secondary"
              >
                State/Province{" "}
                {requiresState ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span className="text-gray-400">(Optional)</span>
                )}
              </label>
              {stateList.length > 0 ? (
                <Controller
                  name="billingState"
                  control={control}
                  rules={stateRules}
                  render={({ field }) => (
                    <Select
                      onValueChange={(val) => {
                        if (!val) return; // as for country
                        field.onChange(val);
                        setValue("billingCity", "");
                        setValue("billingZip", "");
                        clearErrors("billingState");
                      }}
                      value={field.value}
                    >
                      <SelectTrigger
                        className={`w-full !max-w-full h-[40px] ${
                          errors.billingState ? "border-red-500" : ""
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
                  id="billingState"
                  type="text"
                  className="w-full !max-w-full h-[40px]"
                  {...register("billingState", {
                    ...stateRules,
                    onChange: () => clearErrors("billingState"),
                  })}
                />
              )}
              {errors.billingState && (
                <p className="text-sm text-red-500 mt-1">
                  {errors.billingState.message as string}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="billingZip"
                className={cn(
                  "mb-2  flex items-baseline justify-between gap-2 text-base",
                  errors.billingZip ? "text-red-500" : "text-gray-700",
                )}
              >
                <span>
                  Postal Code{" "}
                  {hasPostalCodes ? (
                    <span className="text-red-500">*</span>
                  ) : (
                    <span className="text-gray-400">(Optional)</span>
                  )}
                </span>
              </label>
              <Input
                id="billingZip"
                type="text"
                className={`w-full h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                  errors.billingZip ? "border-red-500" : ""
                }`}
                {...register("billingZip", {
                  validate: (value) =>
                    !hasPostalCodes ||
                    !!value?.trim() ||
                    "Postal code is required",
                  onChange: () => clearErrors("billingZip"),
                })}
              />
              {errors.billingZip && (
                <p className="text-sm text-red-500 mt-1">
                  {errors.billingZip.message as string}
                </p>
              )}
            </div>
          </div>
          {auth?.isAuthenticated && (
            <div className="flex items-center gap-2 mt-4">
              <input
                type="checkbox"
                id="isSaveAddressForBilling"
                {...register("isSaveAddressForBilling")}
                className="w-4 h-4"
              />
              <label
                htmlFor="isSaveAddressForBilling"
                className="text-[13px] text-text-primary"
              >
                Save this address in my address book.
              </label>
            </div>
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => {
          onContinue();
        }}
        className="btn-primary"
      >
        CONTINUE
      </button>
    </div>
  );
};

export default BillingStep;
