import { lazy, Suspense } from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import theme from "./theme/theme";
import Layout from "./components/Layout";
import AuthGuard from "./components/AuthGuard";
import Login from "./pages/Login";
const Dashboard = lazy(() => import("./pages/Dashboard"));

function App() {
  return (
    <ChakraProvider theme={theme}>
      <Suspense fallback={<p>Loading workspace…</p>}>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route
              path="/"
              element={
                <AuthGuard>
                  <Layout>
                    <Dashboard />
                  </Layout>
                </AuthGuard>
              }
            />

            <Route
              path="/*"
              element={
                <AuthGuard>
                  <Layout>
                    <Dashboard />
                  </Layout>
                </AuthGuard>
              }
            />
          </Routes>
        </Router>
      </Suspense>
    </ChakraProvider>
  );
}

export default App;
