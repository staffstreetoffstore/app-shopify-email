import { Link, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);

  // Recuperiamo i clienti e filtriamo manualmente per l'iscrizione
  const response = await admin.graphql(
    `#graphql
    query getCustomers {
      customers(first: 250) {
        edges {
          node {
            emailMarketingConsent {
              marketingState
            }
          }
        }
      }
    }`
  );
  
  const data = await response.json();
  const customers = data.data?.customers?.edges || [];
  
  // Contiamo solo quelli con stato SUBSCRIBED
  const customersCount = customers.filter(
    (edge) => edge.node.emailMarketingConsent?.marketingState === "SUBSCRIBED"
  ).length;
  
  const emailsSent = 0; 

  return { customersCount, emailsSent };
};

export default function Index() {
  const { customersCount, emailsSent } = useLoaderData();

  return (
    <s-page heading="Street Off Store">
      
      {/* TITOLO */}
      <div style={{ textAlign: "center", margin: "3rem 0 2rem 0" }}>
        <h1 style={{ fontSize: "3.5rem", fontWeight: "900", margin: "0", letterSpacing: "-1px", color: "#1a1a1a" }}>
          BENVENUTO
        </h1>
        <p style={{ marginTop: "0.5rem", fontSize: "1.1rem", color: "#6b7280" }}>
          Gestisci le tue campagne Email da un unico posto.
        </p>
      </div>

      {/* STATISTICHE */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "20px", marginBottom: "3rem" }}>
        
        {/* Card Clienti - ORA È UN LINK */}
        <Link to="/app/customers" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ 
            backgroundColor: "white", 
            padding: "2rem 1rem", 
            borderRadius: "12px", 
            border: "1px solid #e1e3e5", 
            textAlign: "center", 
            boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
            cursor: "pointer"
          }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem", lineHeight: 1 }}>👥</div>
            <div style={{ fontSize: "2.5rem", fontWeight: "bold", color: "#1a1a1a", lineHeight: 1.2 }}>{customersCount}</div>
            <p style={{ fontSize: "0.9rem", color: "#6b7280", margin: "0.5rem 0 0 0", fontWeight: "500" }}>Iscritti alle Email</p>
          </div>
        </Link>

        {/* Card Email Inviate */}
        <div style={{ 
          backgroundColor: "white", 
          padding: "2rem 1rem", 
          borderRadius: "12px", 
          border: "1px solid #e1e3e5", 
          textAlign: "center", 
          boxShadow: "0 2px 4px rgba(0,0,0,0.05)" 
        }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem", lineHeight: 1 }}>📧</div>
          <div style={{ fontSize: "2.5rem", fontWeight: "bold", color: "#1a1a1a", lineHeight: 1.2 }}>{emailsSent}</div>
          <p style={{ fontSize: "0.9rem", color: "#6b7280", margin: "0.5rem 0 0 0", fontWeight: "500" }}>Email Inviate</p>
        </div>

        {/* Card Vuota */}
        <div style={{ 
          backgroundColor: "#f9fafb", 
          padding: "2rem 1rem", 
          borderRadius: "12px", 
          border: "2px dashed #d1d5db", 
          textAlign: "center", 
          display: "flex", 
          flexDirection: "column", 
          justifyContent: "center", 
          alignItems: "center" 
        }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem", color: "#9ca3af", lineHeight: 1 }}>➕</div>
          <p style={{ fontSize: "0.9rem", color: "#9ca3af", margin: "0.5rem 0 0 0", fontWeight: "500" }}>Spazio per nuove idee</p>
        </div>

      </div>

      {/* FUNZIONI */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
        
        {/* Card Modelli Email */}
        <Link to="/app/templates" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ 
            backgroundColor: "white", 
            padding: "2rem", 
            borderRadius: "12px", 
            border: "1px solid #e1e3e5", 
            boxShadow: "0 2px 4px rgba(0,0,0,0.05)", 
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "1.5rem"
          }}>
            <div style={{ fontSize: "2.5rem", lineHeight: 1 }}>📝</div>
            <div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: "bold", margin: "0 0 0.5rem 0", color: "#1a1a1a" }}>Crea Modelli Email</h3>
              <p style={{ margin: 0, fontSize: "0.95rem", color: "#6b7280" }}>
                Crea e gestisci i template per i tuoi messaggi.
              </p>
            </div>
          </div>
        </Link>

        {/* Card Invia Campagna - ORA ATTIVA E CLICCABILE */}
        <Link to="/app/campaign" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ 
            backgroundColor: "white", 
            padding: "2rem", 
            borderRadius: "12px", 
            border: "1px solid #e1e3e5", 
            boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "1.5rem"
          }}>
            <div style={{ fontSize: "2.5rem", lineHeight: 1 }}>🚀</div>
            <div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: "bold", margin: "0 0 0.5rem 0", color: "#1a1a1a" }}>Invia Campagna</h3>
              <p style={{ margin: 0, fontSize: "0.95rem", color: "#6b7280" }}>
                Invia un modello email ai tuoi iscritti.
              </p>
            </div>
          </div>
        </Link>

      </div>
    </s-page>
  );
}