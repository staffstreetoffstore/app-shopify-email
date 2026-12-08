import { useState } from "react";
import { useLoaderData, Form, useActionData, Link } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { sendPromoEmail } from "../services/email.server";

export const loader = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (!id) throw new Response("ID mancante", { status: 400 });

  const template = await prisma.emailTemplate.findFirst({
    where: { id: Number(id), shop: session.shop },
  });

  if (!template) throw new Response("Modello non trovato", { status: 404 });

  return { template, blocks: JSON.parse(template.htmlBody) };
};

export const action = async ({ request }: any) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const testEmail = formData.get("testEmail");
  const templateId = formData.get("templateId");

  if (!testEmail) return { error: "Inserisci un indirizzo email." };

  try {
    const template = await prisma.emailTemplate.findFirst({
      where: { id: Number(templateId), shop: session.shop },
    });

    if (!template) throw new Error("Modello non trovato");

    const htmlContent = await generateEmailHtml(JSON.parse(template.htmlBody), admin, session.shop);

    await sendPromoEmail(session.shop, testEmail as string, template.subject, htmlContent);

    return { success: true };
  } catch (error) {
    console.error(error);
    return { error: "Errore durante l'invio. Controlla le impostazioni email." };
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

export default function ViewTemplatePage() {
  const { template, blocks } = useLoaderData() as any;
  const actionData = useActionData() as any;
  const [testEmail, setTestEmail] = useState("");

  return (
    <s-page heading={template.name}>
      <div slot="primary-action">
        <Link to="/app/templates" style={{ textDecoration: 'none' }}>
          <button style={{ padding: '10px 20px', backgroundColor: '#000', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>Torna alla lista</button>
        </Link>
      </div>

      <div style={{ display: "flex", gap: "2rem" }}>
        
        {/* AREA ANTEPRIMA */}
        <div style={{ flex: 2, backgroundColor: "#e5e7eb", padding: "2rem", borderRadius: "8px" }}>
          <div style={{ backgroundColor: "white", maxWidth: "600px", margin: "0 auto", padding: "2rem", borderRadius: "8px", minHeight: "500px" }}>
             {blocks.map((block: any) => (
              <div key={block.id} style={{ padding: "1rem", textAlign: block.styles.textAlign }}>
                {block.type === 'logo' && block.content && <img src={block.content} style={{ width: block.styles.width, maxWidth: "100%" }} />}
                {block.type === 'text' && <p style={{ fontSize: block.styles.fontSize, margin: 0 }}>{block.content}</p>}
                {block.type === 'products' && block.content && (
                   <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${block.styles.width}, 1fr))`, gap: "1rem" }}>
                     {JSON.parse(block.content).map((p: any) => (
                       <div key={p.id} style={{ textDecoration: "none", color: "inherit", textAlign: "center" }}>
                         {p.images?.[0] && <img src={p.images[0].originalSrc} alt={p.title} style={{ width: "100%", borderRadius: "4px" }} />}
                         <p style={{ fontSize: "0.8rem", fontWeight: "bold", color: "#005bd3" }}>{p.title}</p>
                         <p style={{ fontSize: "0.75rem", color: "#6b7280" }}>{p.variants?.[0]?.price} €</p>
                       </div>
                     ))}
                   </div>
                )}
                {block.type === 'footer' && block.footerData && (
                   <div style={{ backgroundColor: "#111", color: "white", padding: "1rem", borderRadius: "4px", display: "flex", justifyContent: "space-between", fontSize: "0.8rem" }}>
                     <div>{block.content ? <img src={block.content} width="80px" /> : "Logo"}</div>
                     <div>{block.footerData.address}</div>
                     <div>Social Links</div>
                   </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* PANNELLO DI CONTROLLO */}
        <div style={{ flex: 1, backgroundColor: "#f9fafb", padding: "1.5rem", borderRadius: "8px", border: "1px solid #e1e3e5", height: "fit-content" }}>
          <h3 style={{ fontSize: "1.1rem", fontWeight: "bold", marginBottom: "1rem" }}>Invia Email di Prova</h3>
          <p style={{ fontSize: "0.9rem", color: "#6b7280", marginBottom: "1rem" }}>
            Inserisci il tuo indirizzo email per ricevere un'anteprima.
          </p>

          <Form method="post" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <input type="hidden" name="templateId" value={template.id} />
            <input type="email" name="testEmail" placeholder="la-tua-email@esempio.it" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} style={{ padding: "10px", border: "1px solid #d1d5db", borderRadius: "6px", width: "100%", fontSize: "1rem" }} required />
            <button type="submit" style={{ padding: "12px", backgroundColor: "#000", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>✉️ Invia Prova</button>
          </Form>

          {actionData?.success && <p style={{ color: "#10b981", marginTop: "1rem", fontSize: "0.9rem" }}>✅ Email inviata con successo!</p>}
          {actionData?.error && <p style={{ color: "red", marginTop: "1rem", fontSize: "0.9rem" }}>❌ {actionData.error}</p>}
        </div>
      </div>
    </s-page>
  );
}