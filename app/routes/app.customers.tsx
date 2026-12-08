import { useLoaderData, useSearchParams, Link } from "react-router";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: any) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  
  // Leggiamo i cursori dall'URL (se ci sono)
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");

  // Costruiamo la query GraphQL. Se c'è 'after' o 'before', li passiamo a Shopify.
  const response = await admin.graphql(
    `#graphql
    query getCustomers($first: Int, $after: String, $before: String) {
      customers(first: $first, after: $after, before: $before, query: "email_marketing_state:SUBSCRIBED") {
        edges {
          cursor
          node {
            id
            firstName
            lastName
            email
          }
        }
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
      }
    }`,
    {
      variables: {
        first: 50, // 50 clienti per pagina
        after: after || null,
        before: before || null,
      },
    }
  );

  const data = await response.json();
  const customers = data.data?.customers?.edges.map((edge: any) => edge.node) || [];
  const pageInfo = data.data?.customers?.pageInfo || {};

  return { customers, pageInfo };
};

export default function CustomersPage() {
  const { customers, pageInfo } = useLoaderData() as any;
  const [searchParams] = useSearchParams();

  // Funzione per costruire l'URL con il cursore corretto
  const getPageUrl = (cursor: string, direction: 'next' | 'prev') => {
    const params = new URLSearchParams();
    if (direction === 'next') {
      params.set("after", cursor);
    } else {
      params.set("before", cursor);
    }
    return `/app/customers?${params.toString()}`;
  };

  return (
    <s-page heading="Clienti Iscritti">
      <s-section>
        {customers.length === 0 ? (
          <s-paragraph>Nessun cliente iscritto alle email al momento.</s-paragraph>
        ) : (
          <>
            <div style={{ overflowX: "auto", marginBottom: "1.5rem" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #e1e3e5" }}>
                    <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Nome</th>
                    <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Email</th>
                    <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Stato</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer: any) => (
                    <tr key={customer.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "12px 16px" }}>
                        {customer.firstName || "N/D"} {customer.lastName || ""}
                      </td>
                      <td style={{ padding: "12px 16px", color: "#005bd3" }}>{customer.email}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <span style={{ backgroundColor: "#dcfce7", color: "#166534", padding: "4px 8px", borderRadius: "12px", fontSize: "0.8rem", fontWeight: "bold" }}>
                          Iscritto
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* PULSANTI DI PAGINAZIONE */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
              <div>
                {pageInfo.hasPreviousPage && (
                  <Link to={getPageUrl(pageInfo.startCursor, 'prev')} style={{ textDecoration: "none" }}>
                    <button style={{ padding: "10px 20px", backgroundColor: "white", border: "1px solid #d1d5db", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>
                      ← Precedente
                    </button>
                  </Link>
                )}
              </div>
              <div>
                {pageInfo.hasNextPage && (
                  <Link to={getPageUrl(pageInfo.endCursor, 'next')} style={{ textDecoration: "none" }}>
                    <button style={{ padding: "10px 20px", backgroundColor: "white", border: "1px solid #d1d5db", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>
                      Successivo →
                    </button>
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </s-section>
    </s-page>
  );
}