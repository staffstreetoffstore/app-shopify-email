import { authenticate } from "../shopify.server";
import { Buffer } from "buffer";

export const action = async ({ request }: any) => {
  const { admin } = await authenticate.admin(request);
  
  const formData = await request.formData();
  const file = formData.get("file") as File;

  if (!file) {
    return new Response(JSON.stringify({ error: "Nessun file caricato" }), { status: 400 });
  }

  // Convertiamo il file in base64 per l'API di Shopify
  const buffer = await file.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");

  // Chiamata GraphQL per creare il file su Shopify
  const response = await admin.graphql(
    `#graphql
    mutation fileCreate($files: [FileCreateInput!]!) {
      fileCreate(files: $files) {
        files {
          ... on MediaImage {
            image {
              url
            }
          }
        }
      }
    }`,
    {
      variables: {
        files: [{
          alt: file.name,
          contentType: "IMAGE",
          originalSource: `data:${file.type};base64,${base64}`,
        }],
      },
    }
  );

  const data = await response.json();
  
  // Estraiamo l'URL pubblico dell'immagine caricata
  const imageUrl = data.data?.fileCreate?.files?.[0]?.image?.url;

  if (!imageUrl) {
    return new Response(JSON.stringify({ error: "Errore nel caricamento" }), { status: 500 });
  }

  return new Response(JSON.stringify({ url: imageUrl }), { status: 200 });
};