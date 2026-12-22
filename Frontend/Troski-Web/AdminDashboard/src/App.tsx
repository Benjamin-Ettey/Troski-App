import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthProvider";
import ProtectedRoute from "./routes/ProtectedRoute";
import DashboardLayout from "./layouts/DashboardLayout";

import Login from "./pages/Login";
import Overview from "./pages/Overview";
import Application from "./pages/Application";
import ApplicationReview from "./pages/ApplicationReview";
import Drivers from "./pages/Drivers.tsx";
import Passengers from "./pages/Passengers.tsx";
import MessageLogs from "./pages/MessageLogs.tsx";
import PassengerHistory from "./pages/PassengerHistory.tsx";
import DriverHistory from "./pages/DriverHistory.tsx";
import Refunds from "./pages/Refunds.tsx";
import Reports from "./pages/Reports.tsx";
import AuditLogs from "./pages/AuditLogs.tsx";
import NotFound from "./pages/NotFound";

const App = () => {
  return (
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<Overview />} />

                <Route path="/applications" element={<Application />} />

                <Route
                    path="/applications/:applicationId"
                    element={<ApplicationReview />}
                />

                <Route
                    path="/drivers"
                    element={<Drivers />}
                />

                <Route
                    path="/passengers"
                    element={<Passengers />}
                />

                <Route
                    path="/audit-logs"
                    element={
                      <AuditLogs />
                    }
                />

                <Route
                    path="/message-logs"
                    element={
                      <MessageLogs />
                    }
                />

                <Route
                    path="/passenger-history"
                    element={
                      <PassengerHistory />
                    }
                />

                <Route
                    path="/driver-history"
                    element={
                      <DriverHistory />
                    }
                />

                <Route
                    path="/refunds"
                    element={<Refunds />}
                />

                <Route
                    path="/reports"
                    element={
                      <Reports />
                    }
                />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
  );
};

export default App;