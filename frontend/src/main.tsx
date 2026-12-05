import { StrictMode, Suspense, lazy, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/archivo/standard.css"; // weight + width axes
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { AuthProvider, homeFor, useAuth } from "./lib/auth";
import { Spinner } from "./components/ui";
import { WakeBanner } from "./components/WakeBanner";
import Landing from "./pages/Landing";

const AppShell = lazy(() => import("./layouts/AppShell"));
const SignIn = lazy(() => import("./pages/auth/SignIn"));
const SignUp = lazy(() => import("./pages/auth/SignUp"));
const Join = lazy(() => import("./pages/auth/Join"));
const Pending = lazy(() => import("./pages/auth/Pending"));
const Overview = lazy(() => import("./pages/admin/Overview"));
const Register = lazy(() => import("./pages/admin/Register"));
const People = lazy(() => import("./pages/admin/People"));
const Person = lazy(() => import("./pages/admin/Person"));
const Heatmaps = lazy(() => import("./pages/admin/Heatmaps"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const Settings = lazy(() => import("./pages/admin/Settings"));
const MyAttendance = lazy(() => import("./pages/member/MyAttendance"));
const Account = lazy(() => import("./pages/member/Account"));
const Kiosk = lazy(() => import("./pages/Kiosk"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
});

function Gate({ need, children }: { need: "guest" | "active" | "admin" | "pending"; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (need === "guest") return user ? <Navigate to={homeFor(user)} replace /> : children;
  if (!user) return <Navigate to="/signin" replace />;
  if (need === "pending") return user.status === "pending" ? children : <Navigate to={homeFor(user)} replace />;
  if (user.status === "pending") return <Navigate to="/app/pending" replace />;
  if (need === "admin" && user.role === "member") return <Navigate to="/app/me" replace />;
  return children;
}

const TITLES: Record<string, string> = {
  "/": "Rollcall · Face attendance for offices and schools",
  "/signin": "Sign in · Rollcall",
  "/signup": "Create a workspace · Rollcall",
  "/join": "Join a workspace · Rollcall",
  "/kiosk": "Kiosk · Rollcall",
};

// SPA head: per-route title, and keep private screens out of search indexes
function useHead() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = pathname.startsWith("/app/") ? pathname.split("/")[2] : "";
    document.title = TITLES[pathname] ?? (page ? `${page[0].toUpperCase()}${page.slice(1)} · Rollcall` : "Not found · Rollcall");
    const robots = document.querySelector('meta[name="robots"]');
    robots?.setAttribute("content", TITLES[pathname] && pathname !== "/kiosk" ? "index, follow" : "noindex, nofollow");
  }, [pathname]);
}

function Root() {
  useHead();
  return (
    <AuthProvider>
      <Suspense fallback={<Spinner />}>
        <Outlet />
      </Suspense>
      <WakeBanner />
    </AuthProvider>
  );
}

function AppHome() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user)} replace />;
}

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: "/", element: <Landing /> },
      { path: "/signin", element: <Gate need="guest"><SignIn /></Gate> },
      { path: "/signup", element: <Gate need="guest"><SignUp /></Gate> },
      { path: "/join", element: <Gate need="guest"><Join /></Gate> },
      { path: "/kiosk", element: <Kiosk /> },
      { path: "/app/pending", element: <Gate need="pending"><Pending /></Gate> },
      {
        path: "/app",
        element: <Gate need="active"><AppShell /></Gate>,
        children: [
          { index: true, element: <AppHome /> },
          { path: "me", element: <MyAttendance /> },
          { path: "account", element: <Account /> },
          { path: "overview", element: <Gate need="admin"><Overview /></Gate> },
          { path: "register", element: <Gate need="admin"><Register /></Gate> },
          { path: "people", element: <Gate need="admin"><People /></Gate> },
          { path: "people/:id", element: <Gate need="admin"><Person /></Gate> },
          { path: "heatmaps", element: <Gate need="admin"><Heatmaps /></Gate> },
          { path: "reports", element: <Gate need="admin"><Reports /></Gate> },
          { path: "settings", element: <Gate need="admin"><Settings /></Gate> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
