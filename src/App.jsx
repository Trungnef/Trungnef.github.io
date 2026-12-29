import { lazy, Suspense } from "react";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import Landing from "./Pages/Landing";
import NotFound from "./Pages/404";
import Footer from "./components/Footer";

const AnimatedBackground = lazy(() => import("./components/Background"));
const ProjectDetails = lazy(() => import("./components/ProjectDetail"));
const ProtectedRoute = lazy(() => import("./components/ProtectedRoute"));
const Dashboard = lazy(() => import("./Pages/Dashboard"));
const Login = lazy(() => import("./Pages/Login"));

// Project details, sign-in and dashboard keep their original dark theme.
const DarkLayout = () => (
  <div className="dark-pages">
    <Suspense fallback={null}>
      <div className="pointer-events-none">
        <AnimatedBackground />
      </div>
      <Outlet />
    </Suspense>
  </div>
);

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<DarkLayout />}>
            <Route
              path="/project/:slug"
              element={
                <>
                  <ProjectDetails />
                  <div className="site">
                    <Footer />
                  </div>
                </>
              }
            />
            <Route path="/login" element={<Login />} />
            <Route
              path="/dashboard/*"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </HelmetProvider>
  );
}
