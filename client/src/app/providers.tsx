import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { store } from "./store";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./queryClient";
import { ToastProvider } from "../components/Toast";
import { AuthProvider } from "../auth/AuthContext";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
    </Provider>
  );
}
