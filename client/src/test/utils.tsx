import type { ReactElement, ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { createAppStore } from "../app/store";
import { ToastProvider } from "../components/Toast";

export function renderWithProviders(ui: ReactElement, route = "/") {
  const store = createAppStore();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </ToastProvider>
    </Provider>
  );
  return render(ui, { wrapper: Wrapper });
}
