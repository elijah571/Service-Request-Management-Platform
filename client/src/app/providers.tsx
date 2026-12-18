import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { store } from "./store";
import { ToastProvider } from "../components/Toast";
import { AuthProvider } from "../auth/AuthContext";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </Provider>
  );
}
