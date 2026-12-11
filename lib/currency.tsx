"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const CurrencyContext = createContext("MWK");

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrency] = useState("MWK");

  useEffect(() => {
    let mounted = true;
    api.hotelCurrency().then((value) => { if (mounted) setCurrency(value); }).catch(() => {});
    const onCurrencyChange = (event: Event) => {
      const value = (event as CustomEvent<string>).detail;
      if (/^[A-Z]{3}$/.test(value)) setCurrency(value);
    };
    window.addEventListener("hms-currency-change", onCurrencyChange);
    return () => {
      mounted = false;
      window.removeEventListener("hms-currency-change", onCurrencyChange);
    };
  }, []);

  return <CurrencyContext.Provider value={currency}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}

export function CurrencyCode() {
  return <>{useCurrency()}</>;
}
