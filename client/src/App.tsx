import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Dashboard } from "./pages/Dashboard";
import { RequestsList } from "./pages/RequestsList";
import { NewRequest } from "./pages/NewRequest";
import { RequestDetail } from "./pages/RequestDetail";
import { Team } from "./pages/Team";

// Sends each role to a sensible landing page.
function Home() {
  const { user } = useAuth();
  if (user?.role === "CUSTOMER") return <Navigate to="/requests" replace />;
  return <Navigate to="/dashboard" replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/requests" element={<RequestsList />} />
        <Route
          path="/requests/new"
          element={
            <RequireAuth roles={["CUSTOMER"]}>
              <NewRequest />
            </RequireAuth>
          }
        />
        <Route path="/requests/:id" element={<RequestDetail />} />
        <Route
          path="/team"
          element={
            <RequireAuth roles={["ADMIN"]}>
              <Team />
            </RequireAuth>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
