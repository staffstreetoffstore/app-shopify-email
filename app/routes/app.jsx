import { Outlet, useLoaderData, useRouteError, useLocation, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData();
  const location = useLocation();
  const navigate = useNavigate();

  // Mostriamo il pulsante "Indietro" solo se NON siamo nella Dashboard (Home)
  const isHome = location.pathname === "/app" || location.pathname === "/app/";

  return (
    <AppProvider apiKey={apiKey}>
      
      {/* PULSANTE INDIETRO FLUTTUANTE */}
      {!isHome && (
        <div style={{ position: "fixed", top: "12px", left: "12px", zIndex: 99999 }}>
          <button 
            onClick={() => navigate(-1)} 
            style={{ 
              display: "flex", alignItems: "center", gap: "5px", background: "white", 
              border: "1px solid #d1d5db", borderRadius: "8px", cursor: "pointer", 
              padding: "8px 16px", fontSize: "14px", fontWeight: "600", color: "#333", 
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)" 
            }}
          >
            <span style={{ fontSize: "18px" }}>←</span> Indietro
          </button>
        </div>
      )}

      {/* MENU LATERALE CON DASHBOARD E IMPOSTAZIONI */}
      <s-app-nav>
        <s-link href="/app" rel="home">Dashboard</s-link>
        <s-link href="/app/settings">Impostazioni</s-link>
      </s-app-nav>
      
      <div style={{ paddingTop: isHome ? "0" : "60px" }}>
        <Outlet />
      </div>
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};