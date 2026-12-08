import { useLoaderData, Form, useActionData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { sendPromoEmail } from "../services/email.server";
import { useState } from "react";

export const loader = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const templates = await prisma.emailTemplate.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
  });
  return { templates };
};

export const action = async ({ request }: any) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const templateId = formData.get("templateId");

  if (!templateId) {
    return { error: "Seleziona un modello da inviare." };
  }

  try {
    const template = await prisma.emailTemplate.findFirst({
      where: { id: Number(templateId), shop: session.shop },
    });

    if (!template) {
      return { error: "Modello non trovato." };
    }

    const customersResponse = await admin.graphql(
      `#graphql
      query getSubscribedCustomers {
        customers(first: 250, query: "email_marketing_state:SUBSCRIBED") {
          edges {
            node {
              email
            }
          }
        }
      }`
    );
    const customersData = await customersResponse.json();
    const customers = customersData.data?.customers?.edges || [];

    if (customers.length === 0) {
      return { error: "Nessun cliente iscritto alla newsletter trovato." };
    }

    const htmlContent = await generateEmailHtml(JSON.parse(template.htmlBody), admin, session.shop);

    let successCount = 0;
    for (const edge of customers) {
      const email = edge.node.email;
      if (email) {
        try {
          await sendPromoEmail(session.shop, email, template.subject, htmlContent);
          successCount++;
        } catch (err) {
          console.error(`Errore invio a ${email}:`, err);
        }
      }
    }

    return { success: true, count: successCount };

  } catch (error) {
    console.error(error);
    return { error: "Errore durante l'invio della campagna." };
  }
};

// Recupera da Shopify gli URL aggiornati dei prodotti selezionati.
// Usa l'ID Shopify, non l'handle memorizzato nel vecchio template, come riferimento principale.
function toProductGid(productId: any): string | null {
  if (typeof productId !== "string" && typeof productId !== "number") return null;
  const value = String(productId).trim();
  if (!value) return null;
  if (value.startsWith("gid://shopify/Product/")) return value;
  if (/^\d+$/.test(value)) return `gid://shopify/Product/${value}`;
  return null;
}

function escapeHtml(value: any): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function getShopHost(shopDomain: string): string {
  return String(shopDomain)
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .trim();
}

async function getCurrentProducts(admin: any, blocks: any[]) {
  const productsToResolve: any[] = [];
  for (const block of blocks) {
    if (block.type !== "products" || !block.content) continue;
    const products = JSON.parse(block.content);
    if (Array.isArray(products)) productsToResolve.push(...products);
  }

  const ids = Array.from(new Set(
    productsToResolve.map((product) => toProductGid(product?.id)).filter(Boolean)
  )) as string[];

  const productsById = new Map<string, any>();
  // Shopify accetta un array di ID nella query nodes; li dividiamo in gruppi prudenti.
  for (let index = 0; index < ids.length; index += 100) {
    const batch = ids.slice(index, index + 100);
    const response = await admin.graphql(
      `#graphql
      query getProductsForEmail($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id
            title
            handle
            onlineStoreUrl
            featuredImage { url }
            variants(first: 1) {
              nodes { price }
            }
          }
        }
      }`,
      { variables: { ids: batch } }
    );

    const result = await response.json();
    if (result.errors?.length) {
      console.error("Errore Shopify durante il recupero dei prodotti per l'email:", result.errors);
      throw new Error("Impossibile recuperare i link aggiornati dei prodotti Shopify.");
    }

    for (const product of result.data?.nodes || []) {
      if (product?.id) productsById.set(product.id, product);
    }
  }

  return productsById;
}

// Genera il corpo dell'email usando il link onlineStoreUrl restituito da Shopify.
// Se Shopify non restituisce onlineStoreUrl, usa il dominio myshopify del negozio
// e l'handle aggiornato recuperato tramite ID prodotto.
async function generateEmailHtml(blocks: any[], admin: any, shopDomain: string) {
  const productsById = await getCurrentProducts(admin, blocks);
  const shopHost = getShopHost(shopDomain);

  if (!shopHost) throw new Error("Dominio del negozio Shopify non disponibile.");

  return blocks.map((block) => {
    if (block.type === "text") {
      return `<p style="font-size:${block.styles.fontSize}; text-align:${block.styles.textAlign};">${block.content}</p>`;
    }

    if (block.type === "logo" && block.content) {
      return `<img src="${escapeHtml(block.content)}" style="width:${block.styles.width}; display:block; margin:0 auto;" />`;
    }

    if (block.type === "products" && block.content) {
      const products = JSON.parse(block.content);
      if (!Array.isArray(products)) return "";

      return `<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(${block.styles.width}, 1fr)); gap:10px;">
        ${products.map((product: any) => {
          const gid = toProductGid(product?.id);
          const currentProduct = gid ? productsById.get(gid) : null;

          // Se c'è un ID Shopify ma il prodotto non esiste più, non usare un handle
          // potenzialmente vecchio: evitiamo di creare un collegamento ad un altro articolo.
          const currentHandle = currentProduct?.handle || (!gid ? product?.handle : null);
          const productUrl = currentProduct?.onlineStoreUrl || (
            currentHandle ? `https://${shopHost}/products/${encodeURIComponent(currentHandle)}` : null
          );

          const title = currentProduct?.title || product?.title || "Prodotto";
          const imageUrl = currentProduct?.featuredImage?.url
            || product?.images?.[0]?.originalSrc
            || product?.images?.[0]?.url
            || "";
          const price = currentProduct?.variants?.nodes?.[0]?.price
            ?? product?.variants?.[0]?.price
            ?? "";

          const productCard = `
            <div style="text-align:center;">
              ${imageUrl ? `<img src="${escapeHtml(imageUrl)}" width="100%" alt="${escapeHtml(title)}" style="border-radius:4px;" />` : ""}
              <p style="margin:5px 0 0 0; font-weight:bold; color:#005bd3;">${escapeHtml(title)}</p>
              <p style="margin:0; color:#6b7280; font-size:0.9em;">${escapeHtml(price)} €</p>
            </div>
          `;

          return productUrl
            ? `<a href="${escapeHtml(productUrl)}" target="_blank" style="text-decoration:none; color:inherit;">${productCard}</a>`
            : productCard;
        }).join("")}
      </div>`;
    }

    if (block.type === "footer" && block.footerData) {
      const mapLink = block.footerData.address
        ? `https://maps.google.com/?q=${encodeURIComponent(block.footerData.address)}`
        : "#";
      const mapImage = "https://cdn-icons-png.flaticon.com/512/854/854878.png";

      return `
        <div style="background-color: #111111; color: white; padding: 20px; border-radius: 8px; display: flex; justify-content: space-between; font-family: sans-serif; margin-top: 20px;">
          <div style="width: 40%;">
            ${block.content ? `<img src="${block.content}" style="width: 120px; margin-bottom: 10px;" />` : ""}
            <p style="font-size: 12px; color: #9ca3af; margin: 0;">Seguici sui social</p>
          </div>
          <div style="width: 30%; font-size: 14px;">
            ${block.footerData.instagram ? `<a href="https://instagram.com/${block.footerData.instagram.replace("@", "")}" style="color:white; text-decoration:none; display:block; margin-bottom:5px;">📸 Instagram</a>` : ""}
            ${block.footerData.facebook ? `<a href="${block.footerData.facebook.includes("http") ? block.footerData.facebook : `https://facebook.com/${block.footerData.facebook}`}" style="color:white; text-decoration:none; display:block; margin-bottom:5px;">📘 Facebook</a>` : ""}
            ${block.footerData.website ? `<a href="${block.footerData.website.includes("http") ? block.footerData.website : `https://${block.footerData.website}`}" style="color:white; text-decoration:none; display:block; margin-bottom:5px;">🌐 Sito Web</a>` : ""}
            ${block.footerData.whatsapp ? `<a href="https://wa.me/${block.footerData.whatsapp.replace(/\s/g, "")}" style="color:white; text-decoration:none; display:block; margin-bottom:5px;">💬 WhatsApp</a>` : ""}
            ${block.footerData.tiktok ? `<a href="https://tiktok.com/@${block.footerData.tiktok.replace("@", "")}" style="color:white; text-decoration:none; display:block; margin-bottom:5px;">🎵 TikTok</a>` : ""}
          </div>
          <div style="width: 25%; text-align: center;">
            ${block.footerData.address ? `<a href="${mapLink}" target="_blank"><img src="${mapImage}" style="width: 50px; height: auto;" alt="Mappa" /><p style="font-size: 10px; color: #9ca3af; margin: 5px 0 0 0;">Apri in Maps</p></a>` : ""}
          </div>
        </div>
      `;
    }

    return "";
  }).join("");
}

export default function CampaignPage() {
  const { templates } = useLoaderData() as any;
  const actionData = useActionData() as any;
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  return (
    <s-page heading="Invia Campagna">
      
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: "bold", margin: 0 }}>
          Seleziona un modello da inviare
        </h2>
        
        <Form method="post">
          <input type="hidden" name="templateId" value={selectedTemplateId || ""} />
          <button 
            type="submit" 
            disabled={!selectedTemplateId || isSubmitting}
            style={{ 
              padding: '10px 20px', 
              backgroundColor: selectedTemplateId ? '#000000' : '#d1d5db', 
              color: '#ffffff', 
              border: 'none', 
              borderRadius: '8px', 
              cursor: selectedTemplateId ? 'pointer' : 'not-allowed', 
              fontWeight: 'bold', 
              fontSize: '14px' 
            }}
          >
            {isSubmitting ? "Invio in corso..." : "Invia Campagna"}
          </button>
        </Form>
      </div>

      <s-section>
        {templates.length === 0 ? (
          <s-paragraph>Non hai ancora creato nessun modello.</s-paragraph>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e1e3e5" }}>
                  <th style={{ padding: "12px 16px", width: "40px" }}></th>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Nome</th>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Oggetto</th>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Data creazione</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((template: any) => (
                  <tr 
                    key={template.id} 
                    style={{ 
                      borderBottom: "1px solid #f3f4f6",
                      backgroundColor: selectedTemplateId === template.id.toString() ? "#f0f7ff" : "transparent"
                    }}
                  >
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      <input 
                        type="radio" 
                        name="selectedTemplate" 
                        value={template.id}
                        checked={selectedTemplateId === template.id.toString()}
                        onChange={(e) => setSelectedTemplateId(e.target.value)}
                        style={{ cursor: "pointer", width: "18px", height: "18px" }}
                      />
                    </td>
                    <td style={{ padding: "12px 16px", fontWeight: "bold" }}>{template.name}</td>
                    <td style={{ padding: "12px 16px", color: "#6b7280" }}>{template.subject}</td>
                    <td style={{ padding: "12px 16px", color: "#6b7280" }}>{new Date(template.createdAt).toLocaleDateString("it-IT")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </s-section>

      {actionData?.error && (
        <s-banner tone="critical" heading="Errore">
          {actionData.error}
        </s-banner>
      )}

      {actionData?.success && (
        <s-banner tone="success" heading="Campagna inviata!">
          Email inviata con successo a {actionData.count} clienti.
        </s-banner>
      )}

    </s-page>
  );
}