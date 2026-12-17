import { createBrowserRouter } from "react-router-dom";
import { AuthGuard, RoleGuard, PublicOnly, SetPasswordGuard, HomeRedirect } from "./guards";
import { AppShell } from "./AppShell";
import { NotFoundPage } from "./NotFoundPage";
import { SignIn } from "../features/auth/SignIn";
import { Register } from "../features/auth/Register";
import { VerifyEmail } from "../features/auth/VerifyEmail";
import { ForgotPassword } from "../features/auth/ForgotPassword";
import { ResetCode } from "../features/auth/ResetCode";
import { NewPassword } from "../features/auth/NewPassword";
import { SetPassword } from "../features/auth/SetPassword";
import { RequestsListPage } from "../features/requests/RequestsListPage";
import { NewRequestPage } from "../features/requests/NewRequestPage";
import { RequestDetailPage } from "../features/requests/RequestDetailPage";
import { AgentOverview } from "../features/dashboard/AgentOverview";
import { AdminDashboard } from "../features/dashboard/AdminDashboard";
import { TeamPage } from "../features/team/TeamPage";
import { AccountPage } from "../features/account/AccountPage";

export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: "/login", element: <SignIn /> },
      { path: "/register", element: <Register /> },
      { path: "/verify-email", element: <VerifyEmail /> },
      { path: "/forgot-password", element: <ForgotPassword /> },
      { path: "/forgot-password/code", element: <ResetCode /> },
      { path: "/reset-password", element: <NewPassword /> },
    ],
  },
  { path: "/set-password", element: <SetPasswordGuard><SetPassword /></SetPasswordGuard> },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <HomeRedirect /> },
          { path: "/requests", element: <RequestsListPage /> },
          { path: "/requests/new", element: <RoleGuard roles={["CUSTOMER"]}><NewRequestPage /></RoleGuard> },
          { path: "/requests/:id", element: <RequestDetailPage /> },
          { path: "/overview", element: <RoleGuard roles={["AGENT"]}><AgentOverview /></RoleGuard> },
          { path: "/dashboard", element: <RoleGuard roles={["ADMIN"]}><AdminDashboard /></RoleGuard> },
          { path: "/team", element: <RoleGuard roles={["ADMIN"]}><TeamPage /></RoleGuard> },
          { path: "/account", element: <AccountPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
