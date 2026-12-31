"use client";

import { Button } from "@/components/ui/button";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import {
  deletecustomeraddress,
  fetchCustomerAddress,
  updateCustomerAddress,
} from "@/redux/slices/myaccountSlice";
import { RootState } from "@/redux/store";
import { Country, State } from "country-state-city";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ConfirmationModal from "../modal/confirmationModal";
import { addrInputCls, addrSelectCls, FieldLabel } from "./addressFormHelpers";
import {
  countriesWithoutPostalCode,
  countriesWithoutState,
} from "@/const/country-level";

const MyAddress = () => {
  const dispatch = useAppDispatch();
  const [errors, setErrors] = useState({
    firstName: "",
    lastName: "",
    addressLine1: "",
    city: "",
    state: "",
    zip: "",
    country: "",
  });

  const { loading, error, customerAddresses } = useAppSelector(
    (state: RootState) => state.myaccount,
  );

  const [deleteId, setDeleteId] = useState<number | string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const countryList = Country.getAllCountries().map((c) => ({
    name: c.name,
    code: c.isoCode,
  }));

  const stateList = useMemo(() => {
    if (!editData?.country || countriesWithoutState.includes(editData?.country))
      return [];

    return State?.getStatesOfCountry(editData?.country).map((s) => ({
      name: s.name,
      code: s.isoCode,
    }));
  }, [editData?.country]);
  const hasPostalCode = !countriesWithoutPostalCode.includes(editData?.country);
  const handleDelete = async () => {
    if (deleteId == null) return;
    setDeleting(true);
    try {
      await dispatch(deletecustomeraddress({ id: deleteId })).unwrap();
      dispatch(fetchCustomerAddress());
    } catch (err) {
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const openEditModal = (item: any) => {
    setEditData({
      addressId: item.id,
      addressLine1: item.addressLine1,
      addressLine2: item.addressLine2,
      city: item.city,
      state: item.state,
      zip: item.zip,
      country: item.country,
      firstName: item.firstName,
      lastName: item.lastName,
      companyName: item.companyName,
      phone: item.phoneNumber,
    });

    setShowModal(true);
  };

  const handleUpdate = async () => {
    const newErrors = {
      firstName: editData.firstName ? "" : "First Name is required",
      lastName: editData.lastName ? "" : "Last Name is required",
      addressLine1: editData.addressLine1 ? "" : "Address Line 1 is required",
      city: editData.city ? "" : "City is required",
      // Required only when the country has states to pick from
      state: stateList.length > 0 && !editData.state ? "State is required" : "",
      zip: hasPostalCode && !editData.zip ? "Zip is required" : "",
      country: editData.country ? "" : "Country is required",
    };

    setErrors(newErrors);

    if (Object.values(newErrors).some((err) => err !== "")) {
      return;
    }

    const payload = {
      addressLine1: editData.addressLine1,
      addressLine2: editData.addressLine2,
      city: editData.city,
      state: editData.state,
      zip: editData.zip,
      country: editData.country,
      firstName: editData.firstName,
      lastName: editData.lastName,
      companyName: editData.companyName,
      phoneNumber: editData.phone,
    };

    try {
      await dispatch(
        updateCustomerAddress({
          id: editData.addressId,
          data: payload,
        }),
      ).unwrap();

      setShowModal(false);
      dispatch(fetchCustomerAddress());
    } catch (err) {}
  };

  useEffect(() => {
    dispatch(fetchCustomerAddress());
  }, [dispatch]);

  return (
    <div className="max-w-[800px] mx-auto">
      {/* Skeleton Loader */}
      {showModal ? (
        <>
          <div className="rounded-lg w-full max-w-full p-6 relative">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* First Name */}
              <div>
                <FieldLabel htmlFor="edit-firstName" required>
                  First Name
                </FieldLabel>
                <input
                  id="edit-firstName"
                  className={addrInputCls()}
                  value={editData?.firstName || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      firstName: e.target.value,
                    })
                  }
                />
                {errors.firstName && (
                  <p className="text-red-500 text-[12px] mt-1">
                    {errors.firstName}
                  </p>
                )}
              </div>

              {/* Last Name */}

              <div>
                <FieldLabel htmlFor="edit-lastName" required>
                  Last Name
                </FieldLabel>
                <input
                  id="edit-lastName"
                  className={addrInputCls()}
                  value={editData?.lastName || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      lastName: e.target.value,
                    })
                  }
                />
                {errors.lastName && (
                  <p className="text-red-500 text-[14px] mt-1">
                    {errors.lastName}
                  </p>
                )}
              </div>
              {/* Company */}
              <div>
                <FieldLabel htmlFor="edit-companyName">Company Name</FieldLabel>
                <input
                  id="edit-companyName"
                  className={addrInputCls()}
                  value={editData?.companyName || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      companyName: e.target.value,
                    })
                  }
                />
              </div>

              {/* Phone */}
              <div>
                <FieldLabel htmlFor="edit-phoneNumber">Phone Number</FieldLabel>
                <input
                  id="edit-phoneNumber"
                  className={addrInputCls()}
                  value={editData?.phone || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      phone: e.target.value,
                    })
                  }
                />
              </div>
              {/* Address Line 1 */}
              <div>
                <FieldLabel htmlFor="edit-address1" required>
                  Address Line 1
                </FieldLabel>
                <input
                  id="edit-address1"
                  className={addrInputCls()}
                  value={editData?.addressLine1 || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      addressLine1: e.target.value,
                    })
                  }
                />
                {errors.addressLine1 && (
                  <p className="text-red-500 text-[14px] mt-1">
                    {errors.addressLine1}
                  </p>
                )}
              </div>
              {/* Address Line 2 */}
              <div>
                <FieldLabel htmlFor="edit-address2">Address Line 2</FieldLabel>
                <input
                  id="edit-address2"
                  className={addrInputCls()}
                  value={editData?.addressLine2 || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      addressLine2: e.target.value,
                    })
                  }
                />
              </div>
              {/* City */}
              <div>
                <FieldLabel htmlFor="edit-suburb" required>
                  Suburb/City
                </FieldLabel>
                <input
                  id="edit-suburb"
                  className={addrInputCls()}
                  value={editData?.city || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      city: e.target.value,
                    })
                  }
                />
                {errors.city && (
                  <p className="text-red-500 text-[14px] mt-1">{errors.city}</p>
                )}
              </div>
              {/* Country */}
              <div>
                <FieldLabel htmlFor="edit-country" required>
                  Country
                </FieldLabel>
                <select
                  id="edit-country"
                  className={addrSelectCls()}
                  value={editData?.country}
                  onChange={(e) => {
                    setEditData({
                      ...editData,
                      country: e.target.value,
                      state: "",
                      ...(countriesWithoutPostalCode.includes(
                        e.target.value,
                      ) && { zip: "" }),
                    });
                    // setEditData({
                    //   ...editData,
                    //   state: "",
                    // });
                  }}
                >
                  <option value="" disabled>
                    Choose a Country
                  </option>

                  {countryList.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.country && (
                  <p className="text-red-500 text-[14px] mt-1">
                    {errors.country}
                  </p>
                )}
              </div>

              {/* Zip */}

              <div>
                <FieldLabel htmlFor="edit-zip" required={hasPostalCode}>
                  Zip/Postcode
                </FieldLabel>
                <input
                  id="edit-zip"
                  className={addrInputCls()}
                  value={editData?.zip || ""}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      zip: e.target.value,
                    })
                  }
                />
                {errors.zip && (
                  <p className="text-red-500 text-[14px] mt-1">{errors.zip}</p>
                )}
              </div>
              {/* State */}
              <div>
                <FieldLabel
                  htmlFor="edit-state"
                  required={stateList.length > 0}
                >
                  State/Province
                </FieldLabel>
                {stateList.length > 0 ? (
                  <select
                    id="edit-state"
                    className={addrInputCls()}
                    value={editData?.state || ""}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        state: e.target.value,
                      })
                    }
                  >
                    <option value="" disabled>
                      Choose a State/Province
                    </option>
                    {stateList.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="edit-state"
                    type="text"
                    className={addrInputCls()}
                    value={editData?.state || ""}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        state: e.target.value,
                      })
                    }
                  />
                )}
                {errors.state && (
                  <p className="text-red-500 text-[14px] mt-1">
                    {errors.state}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-4 mt-10">
              <Button
                onClick={handleUpdate}
                disabled={loading}
                className="font-button h-[39px] px-[32px] rounded-[4px] bg-confirmation text-text-on-brand text-[14px] font-light hover:bg-confirmation-hover-light transition-colors w-full sm:w-auto"
              >
                {loading ? "UPDATING..." : "UPDATING ADDRESS"}
              </Button>
              <Button
                onClick={() => setShowModal(false)}
                className="h-[39px] px-[32px] rounded-[4px] !bg-white border border-line !text-text-secondary  text-[14px] font-light   w-full sm:w-auto"
              >
                CANCEL
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          {loading && (
            <div className="flex flex-wrap -mx-[11px]">
              {[...Array(2)].map((_, idx) => (
                <div
                  key={idx}
                  className="w-full min-[551px]:w-[274px] px-[11px] mb-[21px]"
                >
                  <div className="border border-line p-[21px] flex flex-col gap-4 animate-pulse min-h-[215px]">
                    <div className="h-5 bg-gray-200 w-3/4"></div>
                    <div className="h-4 bg-gray-200 w-full"></div>
                    <div className="h-4 bg-gray-200 w-5/6"></div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="text-red-500">Failed to fetch address. {error}</p>
          )}

          {!loading && !error && (
            <ul className="flex flex-wrap items-stretch -mx-[11px] list-none p-0 m-0">
              {/* Address List */}
              {customerAddresses?.map((item: any) => (
                <li
                  key={item.id}
                  className="w-full min-[551px]:w-[274px] px-[11px] mb-[21px] flex"
                >
                  <div className="relative w-full h-full min-h-[215px] bg-white border border-line px-[21px] pt-[21px] pb-14 text-[15px] font-normal leading-[21px] text-text-secondary">
                    <h5 className="text-[15px] leading-[18px] font-normal text-text-secondary mb-[11px]">
                      {item.firstName} {item.lastName}
                    </h5>

                    {item.companyName && <p>{item.companyName}</p>}

                    <p>{item.addressLine1}</p>

                    {item.addressLine2 && <p>{item.addressLine2}</p>}

                    <p>
                      {item.city} {item?.state} {item.zip}
                    </p>

                    <p>{item.country}</p>

                    {item.phoneNumber && (
                      <p className="mt-2">Phone: {item.phoneNumber}</p>
                    )}

                    {/* Edit | Delete */}
                    <div className="absolute bottom-[21px] left-[21px] flex items-center text-[14px] leading-[21px] text-text-secondary">
                      <button
                        onClick={() => openEditModal(item)}
                        className="underline hover:text-confirmation"
                      >
                        Edit
                      </button>

                      <span className="mx-[5px]">|</span>

                      <button
                        onClick={() => setDeleteId(item.id)}
                        className="underline hover:text-confirmation"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              ))}

              {/* New Address tile */}
              <li className="w-full min-[551px]:w-[274px] px-[11px] mb-[21px] flex">
                <Link
                  href="/my-account/addresses/new-address"
                  className="flex w-full h-full min-h-[215px] flex-col items-center justify-center bg-white border border-line text-center text-text-secondary hover:text-confirmation transition-colors"
                >
                  <span className="text-[50px] leading-[50px]">+</span>
                  <span className="text-[15px] leading-[18px]">
                    New Address
                  </span>
                </Link>
              </li>
            </ul>
          )}
        </>
      )}
      <ConfirmationModal
        open={deleteId != null}
        onOpenChange={(open) => !open && !deleting && setDeleteId(null)}
        variant="warning"
        title="Delete Address?"
        description="Are you sure you want to delete this address?"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
};

export default MyAddress;
