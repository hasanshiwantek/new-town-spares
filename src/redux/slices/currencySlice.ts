import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import axiosInstance from "@/lib/axiosInstance";
import { getDetectedCountry } from "@/lib/detectCountry";
import {
  CurrencyFormat,
  setBaseCurrency,
  setCurrencyFormats,
} from "@/lib/money";

export interface Currency extends CurrencyFormat {
  code: string;
  name: string;
  rate: number; // 1 store default = `rate` of this currency (exchangeRate)
  isDefault: boolean;
  // Shown to the shopper, but checkout charges the store default currency
  isDisplayOnly: boolean;
  payload: ApiCurrency; // the currency exactly as /web/currencies returned it
}

export interface ApiCurrency extends CurrencyFormat {
  id: number;
  code: string;
  name: string;
  exchangeRate: string;
  isDefault: boolean;
  isTransactional?: boolean;
  isDisplayOnly?: boolean;
  enabled?: boolean | number | string;
  [key: string]: unknown;
}

interface CurrencyState {
  currencies: Currency[];
  // Store default currency: product prices are in it, and every rate is
  // relative to it
  baseCurrency: string;
  selectedCurrency: string;
  // Whole payload of the selected currency; persisted and sent with the order
  selectedCurrencyPayload: ApiCurrency | null;
  // true once the shopper picks a currency; until then the country's
  // currency (or the store default) is used
  userSelected: boolean;
  // Currency mapped to the shopper's country (first visit), if any
  countryCurrency: string | null;
  // true once the country lookup ran, so it runs only once per browser
  countryChecked: boolean;
  status: "idle" | "loading" | "succeeded" | "failed";
}

const initialState: CurrencyState = {
  currencies: [],
  baseCurrency: "USD",
  selectedCurrency: "USD",
  selectedCurrencyPayload: null,
  userSelected: false,
  countryCurrency: null,
  countryChecked: false,
  status: "idle",
};

// `enabled` may come back as a boolean, 1/0 or "true"/"1"
const isEnabled = (c: ApiCurrency) =>
  c.enabled === undefined ||
  c.enabled === true ||
  c.enabled === 1 ||
  c.enabled === "1" ||
  c.enabled === "true";

// Fetch the store's enabled currencies (default first, then additional)
export const fetchCurrencies = createAsyncThunk(
  "currency/fetchCurrencies",
  async (): Promise<Currency[]> => {
    const res = await axiosInstance.get("web/currencies");
    const data: ApiCurrency[] = (res.data?.data ?? []).filter(Boolean);
    // The backend only returns enabled currencies; the filter stays as a guard
    const currencies = data.filter(isEnabled).map((c: ApiCurrency) => ({
      code: c.code,
      name: c.name,
      rate: Number(c.exchangeRate),
      isDefault: Boolean(c.isDefault),
      // Missing on older backends, which charged every currency as selected
      isDisplayOnly: c.isDisplayOnly === true,
      symbol: c.symbol,
      symbolLocation: c.symbolLocation,
      decimalToken: c.decimalToken,
      thousandsToken: c.thousandsToken,
      decimalPlaces: Number(c.decimalPlaces),
      payload: c,
    }));
    // formatMoney() reads these, so every price uses the store's settings
    setCurrencyFormats(
      data.map((c) => ({
        code: c.code,
        symbol: c.symbol,
        symbolLocation: c.symbolLocation,
        decimalToken: c.decimalToken,
        thousandsToken: c.thousandsToken,
        decimalPlaces: Number(c.decimalPlaces),
      })),
    );
    setBaseCurrency((currencies.find((c) => c.isDefault) ?? currencies[0])?.code);
    return currencies;
  },
  {
    // Several header components dispatch this on mount; only the first runs
    condition: (_, { getState }) => {
      const { status } = (getState() as { currency: CurrencyState }).currency;
      return status !== "loading" && status !== "succeeded";
    },
  },
);

// First visit: open the store in the currency mapped to the shopper's
// country (dashboard "default for countries"). Runs once per browser, and
// never overrides a currency the shopper picked.
export const fetchCountryCurrency = createAsyncThunk(
  "currency/fetchCountryCurrency",
  async (): Promise<string | null> => {
    const geo = await getDetectedCountry();
    const country = String(geo?.country_code || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return null;
    const res = await axiosInstance.get("web/currencies/for-country", {
      params: { country },
    });
    const data = res.data?.data;
    return data?.matched && data?.currency?.code
      ? String(data.currency.code).toUpperCase()
      : null;
  },
  {
    condition: (_, { getState }) => {
      const { userSelected, countryChecked, status } = (
        getState() as { currency: CurrencyState }
      ).currency;
      return !userSelected && !countryChecked && status === "succeeded";
    },
  },
);

// Selects `code` if it is offered, else the store default
const select = (state: CurrencyState, code: string | null | undefined) => {
  const match =
    state.currencies.find((c) => c.code === code) ??
    state.currencies.find((c) => c.isDefault) ??
    state.currencies[0];
  if (!match) return;
  state.selectedCurrency = match.code;
  state.selectedCurrencyPayload = match.payload;
};

const currencySlice = createSlice({
  name: "currency",
  initialState,
  reducers: {
    setSelectedCurrency(state, action: PayloadAction<string>) {
      const match = state.currencies.find((c) => c.code === action.payload);
      if (state.currencies.length && !match) return;
      state.selectedCurrency = action.payload;
      state.selectedCurrencyPayload = match?.payload ?? null;
      state.userSelected = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCurrencies.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchCurrencies.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.currencies = action.payload;
        const base =
          action.payload.find((c) => c.isDefault) ?? action.payload[0];
        if (base) state.baseCurrency = base.code;
        // The shopper's pick if still offered, else their country's currency,
        // else the store default. Also refreshes the saved payload with the
        // latest rate/format.
        select(
          state,
          state.userSelected ? state.selectedCurrency : state.countryCurrency,
        );
      })
      .addCase(fetchCurrencies.rejected, (state) => {
        state.status = "failed";
      })
      .addCase(fetchCountryCurrency.fulfilled, (state, action) => {
        state.countryChecked = true;
        state.countryCurrency = action.payload;
        // The shopper may have picked a currency while the lookup ran
        if (!state.userSelected && action.payload) select(state, action.payload);
      })
      .addCase(fetchCountryCurrency.rejected, (state) => {
        state.countryChecked = true;
      });
  },
});

export const { setSelectedCurrency } = currencySlice.actions;
export default currencySlice.reducer;
