import { useAppSelector } from "@/hooks/useReduxHooks";

const useContactInfo = () => {
  const { storeProfile } = useAppSelector(
    (state: any) => state.storeFront
  );

  return {
    phone: {
      display: storeProfile?.phone || "",
      href: storeProfile?.phone
        ? `tel:${storeProfile.phone}`
        : "",
      number: storeProfile?.phone || "",
    },
    email: {
      display: storeProfile?.email || "",
      href: storeProfile?.email
        ? `mailto:${storeProfile.email}`
        : "",
    },
    address: storeProfile?.storeAddressFull || "",
  };
};

export default useContactInfo;