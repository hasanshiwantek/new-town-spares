import {
  countriesRequiringState,
  countriesWithoutPostalCode,
} from "@/const/country-level";
import axiosInstance from "@/lib/axiosInstance";
import { useEffect, useState } from "react";

// A country or state option: `code` is the ISO code sent to the shipping API
export interface ShippingLocationOption {
  name: string;
  code: string;
}

// The API returns { label, value }; accept { name, code } as well
const toOptions = (list: unknown): ShippingLocationOption[] =>
  Array.isArray(list)
    ? list
        .map((o: any) => ({
          name: String(o?.label ?? o?.name ?? ""),
          code: String(o?.value ?? o?.code ?? o?.isoCode ?? ""),
        }))
        .filter((o) => o.code)
    : [];

// The countries the store ships to (GET web/shipping/countries)
export const useShippingCountries = () => {
  const [countries, setCountries] = useState<ShippingLocationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get("web/shipping/countries", {
        headers: { Accept: "application/json" },
      })
      .then((res) => {
        if (!cancelled) setCountries(toOptions(res.data?.data));
      })
      .catch((err) => {
        if (cancelled) return;
        setCountries([]);
        setError(
          err?.response?.data?.message || "Could not load shipping countries.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { countries, loading, error };
};

// Which address fields a country needs at checkout (GET web/shipping/states)
export interface AddressRules {
  requiresState: boolean;
  hasPostalCodes: boolean;
}

// Used until the API has answered, or when it fails
const fallbackRules = (country?: string | null): AddressRules => ({
  requiresState: countriesRequiringState.includes(country ?? ""),
  hasPostalCodes: !countriesWithoutPostalCode.includes(country ?? ""),
});

const toRules = (country: string, body: any): AddressRules => {
  const fallback = fallbackRules(country);
  return {
    requiresState: body?.requiresState ?? fallback.requiresState,
    hasPostalCodes: body?.hasPostalCodes ?? fallback.hasPostalCodes,
  };
};

// Whether an address has the country, state and ZIP its country needs. Asks
// the API only when the state or ZIP is empty; never rejects.
export const hasRequiredRegion = async (address: {
  country?: string | null;
  state?: string | null;
  zip?: string | null;
}): Promise<boolean> => {
  const { country, state, zip } = address;
  if (!country) return false;
  if (state && zip) return true;
  const rules = await axiosInstance
    .get("web/shipping/states", {
      params: { country },
      headers: { Accept: "application/json" },
    })
    .then((res) => toRules(country, res.data))
    .catch(() => fallbackRules(country));
  return (!rules.requiresState || !!state) && (!rules.hasPostalCodes || !!zip);
};

// The states of `country` the store ships to (GET web/shipping/states).
// Empty when no country is chosen or the country has no states; a stale
// response (country changed meanwhile) is dropped.
export const useShippingStates = (country: string | null | undefined) => {
  const [states, setStates] = useState<ShippingLocationOption[]>([]);
  // Kept with their country, so one country's rules never apply to the next
  const [loaded, setLoaded] = useState<
    (AddressRules & { country: string }) | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStates([]);
    setError(null);
    if (!country) return;
    let cancelled = false;
    setLoading(true);
    axiosInstance
      .get("web/shipping/states", {
        params: { country },
        headers: { Accept: "application/json" },
      })
      .then((res) => {
        if (cancelled) return;
        setStates(toOptions(res.data?.data));
        setLoaded({ country, ...toRules(country, res.data) });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoaded({ country, ...fallbackRules(country) });
        setError(
          err?.response?.data?.message || "Could not load shipping states.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const rulesReady = !!country && loaded?.country === country;
  const { requiresState, hasPostalCodes } =
    rulesReady && loaded ? loaded : fallbackRules(country);

  return { states, loading, error, requiresState, hasPostalCodes, rulesReady };
};
