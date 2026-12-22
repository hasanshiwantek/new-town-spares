"use client";

import { CartQuoteSync } from "@/hooks/useCartQuote";
import { setClearSignIn } from "@/lib/axiosInstance";
import { logout } from "@/redux/slices/authSlice";
import { persistor, store } from "@/redux/store";
import { Provider } from "react-redux";
import { Bounce, ToastContainer } from "react-toastify";
import { PersistGate } from "redux-persist/integration/react";
import StartupFallback from "./layout/StartupFallback";

// A 401 on a signed-in request signs the shopper out (lib/axiosInstance.ts).
// redux-persist writes lazily: flush, so the reload doesn't restore the sign-in.
setClearSignIn(() => {
  store.dispatch(logout());
  return persistor.flush();
});

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <PersistGate loading={<StartupFallback />} persistor={persistor}>
        {/* Prices the cart once for every cart total on the page */}
        <CartQuoteSync />
        {children}
        {/* Toastify container */}
        <ToastContainer
          position="top-center"
          autoClose={2000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick={false}
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="light"
          transition={Bounce}
        />
      </PersistGate>
    </Provider>
  );
}
