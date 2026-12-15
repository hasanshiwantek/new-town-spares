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

// The states of `country` the store ships to (GET web/shipping/states).
// Empty when no country is chosen or the country has no states; a stale
// response (country changed meanwhile) is dropped.
export const useShippingStates = (country: string | null | undefined) => {
  const [states, setStates] = useState<ShippingLocationOption[]>([]);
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
        if (!cancelled) setStates(toOptions(res.data?.data));
      })
      .catch((err) => {
        if (cancelled) return;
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

  return { states, loading, error };
};
