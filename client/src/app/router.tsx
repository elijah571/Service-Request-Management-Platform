import { createBrowserRouter } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { AuthGuard, RoleGuard, PublicOnly, SetPasswordGuard, HomeRedirect } from "./guards";
import { AppShell } from "./AppShell";
import { NotFoundPage } from "./NotFoundPage";
import { LoadingScreen } from "./LoadingScreen";

const SignIn = lazy(() => import("../features/auth/SignIn").then((m) => ({ default: m.SignIn })));
const Register = lazy(() => import("../features/auth/Register").then((m) => ({ default: m.Register })));
const VerifyEmail = lazy(() => import("../features/auth/VerifyEmail").then((m) => ({ default: m.VerifyEmail })));
const ForgotPassword = lazy(() => import("../features/auth/ForgotPassword").then((m) => ({ default: m.ForgotPassword })));
const ResetCode = lazy(() => import("../features/auth/ResetCode").then((m) => ({ default: m.ResetCode })));
const NewPassword = lazy(() => import("../features/auth/NewPassword").then((m) => ({ default: m.NewPassword })));
const SetPassword = lazy(() => import("../features/auth/SetPassword").then((m) => ({ default: m.SetPassword })));
const RequestsListPage = lazy(() => import("../features/requests/RequestsListPage").then((m) => ({ default: m.RequestsListPage })));
const NewRequestPage = lazy(() => import("../features/requests/NewRequestPage").then((m) => ({ default: m.NewRequestPage })));
const RequestDetailPage = lazy(() => import("../features/requests/RequestDetailPage").then((m) => ({ default: m.RequestDetailPage })));
const AgentOverview = lazy(() => import("../features/dashboard/AgentOverview").then((m) => ({ default: m.AgentOverview })));
const AdminDashboard = lazy(() => import("../features/dashboard/AdminDashboard").then((m) => ({ default: m.AdminDashboard })));
const TeamPage = lazy(() => import("../features/team/TeamPage").then((m) => ({ default: m.TeamPage })));
const AccountPage = lazy(() => import("../features/account/AccountPage").then((m) => ({ default: m.AccountPage })));
const NotificationsPage = lazy(() => import("../features/notifications/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));

function page(element: ReactNode) {
  return <Suspense fallback={<LoadingScreen />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: "/login", element: page(<SignIn />) },
      { path: "/register", element: page(<Register />) },
      { path: "/verify-email", element: page(<VerifyEmail />) },
      { path: "/forgot-password", element: page(<ForgotPassword />) },
      { path: "/forgot-password/code", element: page(<ResetCode />) },
      { path: "/reset-password", element: page(<NewPassword />) },
    ],
  },
  { path: "/set-password", element: <SetPasswordGuard>{page(<SetPassword />)}</SetPasswordGuard> },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <HomeRedirect /> },
          { path: "/requests", element: page(<RequestsListPage />) },
          { path: "/requests/new", element: <RoleGuard roles={["CUSTOMER"]}>{page(<NewRequestPage />)}</RoleGuard> },
          { path: "/requests/:id", element: page(<RequestDetailPage />) },
          { path: "/overview", element: <RoleGuard roles={["AGENT"]}>{page(<AgentOverview />)}</RoleGuard> },
          { path: "/dashboard", element: <RoleGuard roles={["ADMIN"]}>{page(<AdminDashboard />)}</RoleGuard> },
          { path: "/team", element: <RoleGuard roles={["ADMIN"]}>{page(<TeamPage />)}</RoleGuard> },
          { path: "/account", element: page(<AccountPage />) },
          { path: "/notifications", element: page(<NotificationsPage />) },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
