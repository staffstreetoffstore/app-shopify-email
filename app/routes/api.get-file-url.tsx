import { authenticate } from "../shopify.server";

export const loader = async ({ request }: any) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const fileId = url.searchParams.get("id");

  if (!fileId) {
    return new Response(JSON.stringify({ error: "ID file mancante" }), { status: 400 });
  }

  // Query GraphQL per ottenere l'URL dell'immagine dato il suo ID
  const response = await admin.graphql(
    `#graphql
    query getFileUrl($id: ID!) {
      node(id: $id) {
        ... on MediaImage {
          image {
            url
          }
        }
      }
    }`,
    { variables: { id: fileId } }
  );

  const data = await response.json();
  const imageUrl = data.data?.node?.image?.url;

  if (!imageUrl) {
    return new Response(JSON.stringify({ error: "URL non trovato" }), { status: 404 });
  }

  return new Response(JSON.stringify({ url: imageUrl }), { status: 200 });
};