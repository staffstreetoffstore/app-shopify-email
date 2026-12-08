import { useLoaderData, Link } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (!id) throw new Response("ID mancante", { status: 400 });

  const template = await prisma.emailTemplate.findFirst({
    where: { id: Number(id), shop: session.shop },
  });

  if (!template) throw new Response("Modello non trovato", { status: 404 });

  return { template };
};

export default function EditTemplatePage() {
  const { template } = useLoaderData() as any;

  return (
    <s-page heading={`Modifica: ${template.name}`}>
      <div slot="primary-action">
        <Link to="/app/templates">
          <button style={{ padding: '10px 20px', backgroundColor: '#000', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
            Torna alla lista
          </button>
        </Link>
      </div>
      <s-section>
        <p>Qui apparirà l'editor per modificare il modello "{template.name}".</p>
        <p><strong>Nota:</strong> Per far funzionare l'editor completo, dobbiamo passare i dati del modello al componente dell'editor che abbiamo già creato.</p>
      </s-section>
    </s-page>
  );
}