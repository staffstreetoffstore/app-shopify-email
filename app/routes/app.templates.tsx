import { useLoaderData, useNavigate, Link, useSubmit, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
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
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType");
  const templateId = Number(formData.get("templateId"));

  if (actionType === "delete") {
    await prisma.emailTemplate.delete({
      where: { id: templateId, shop: session.shop },
    });
  } else if (actionType === "duplicate") {
    const original = await prisma.emailTemplate.findUnique({
      where: { id: templateId, shop: session.shop },
    });
    if (original) {
      await prisma.emailTemplate.create({
        data: {
          shop: original.shop,
          name: `${original.name} (Copia)`,
          subject: original.subject,
          htmlBody: original.htmlBody,
        },
      });
    }
  }
  return redirect("/app/templates");
};

export default function TemplatesPage() {
  const { templates } = useLoaderData() as any;
  const navigate = useNavigate(); 
  const submit = useSubmit();

  // Stato per gestire il modale aperto
  const [activeTemplate, setActiveTemplate] = useState<any>(null);

  return (
    <s-page heading="Modelli Email">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 'bold', margin: 0 }}>I tuoi modelli</h2>
        <button onClick={() => navigate("/app/templates_form")} style={{ padding: '10px 20px', backgroundColor: '#000000', color: '#ffffff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px' }}>
          Crea Modello
        </button>
      </div>

      <s-section>
        {templates.length === 0 ? (
          <s-paragraph>Non hai ancora creato nessun modello. Clicca su "Crea Modello" per iniziare.</s-paragraph>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e1e3e5" }}>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Nome</th>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Oggetto</th>
                  <th style={{ padding: "12px 16px", fontWeight: "bold", color: "#6b7280" }}>Data creazione</th>
                  <th style={{ padding: "12px 16px" }}></th>
                </tr>
              </thead>
              <tbody>
                {templates.map((template: any) => (
                  <tr key={template.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <Link to={`/app/templates_view?id=${template.id}`} style={{ color: "#005bd3", fontWeight: "bold", textDecoration: "none" }}>
                        {template.name}
                      </Link>
                    </td>
                    <td style={{ padding: "12px 16px" }}>{template.subject}</td>
                    <td style={{ padding: "12px 16px" }}>{new Date(template.createdAt).toLocaleDateString("it-IT")}</td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <button 
                        onClick={() => setActiveTemplate(template)} // Apre il modale per questo modello
                        style={{ background: "none", border: "none", cursor: "pointer", fontSize: "20px", padding: "5px", color: "#333" }}
                      >
                        ⋮
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </s-section>

      {/* MODALE PERSONALIZZATO (HTML + CSS) */}
      {activeTemplate && (
        <div 
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0,0,0,0.5)", // Sfondo scuro semitrasparente
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 10000,
          }}
          onClick={() => setActiveTemplate(null)} // Chiude cliccando fuori
        >
          <div 
            onClick={(e) => e.stopPropagation()} // Impedisce la chiusura cliccando dentro
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "2rem",
              width: "90%",
              maxWidth: "450px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: "1rem"
            }}
          >
            <h2 style={{ fontSize: "1.2rem", fontWeight: "bold", margin: 0, marginBottom: "0.5rem" }}>
              Azioni per "{activeTemplate.name}"
            </h2>
            
            <Link 
              to={`/app/templates_form?id=${activeTemplate.id}`} 
              style={{ display: "block", padding: "15px", textDecoration: "none", color: "#333", fontSize: "16px", border: "1px solid #e1e3e5", borderRadius: "8px", textAlign: "center" }}
              onClick={() => setActiveTemplate(null)}
            >
              ✏️ Modifica Modello
            </Link>

            <button 
              onClick={() => {
                const fd = new FormData();
                fd.append("actionType", "duplicate");
                fd.append("templateId", activeTemplate.id.toString());
                submit(fd, { method: "post" });
                setActiveTemplate(null);
              }} 
              style={{ display: "block", width: "100%", padding: "15px", background: "white", border: "1px solid #e1e3e5", color: "#333", fontSize: "16px", cursor: "pointer", borderRadius: "8px" }}
            >
              📋 Duplica Modello
            </button>

            <button 
              onClick={() => {
                if (confirm("Sei sicuro di voler eliminare questo modello?")) {
                  const fd = new FormData();
                  fd.append("actionType", "delete");
                  fd.append("templateId", activeTemplate.id.toString());
                  submit(fd, { method: "post" });
                  setActiveTemplate(null);
                }
              }} 
              style={{ display: "block", width: "100%", padding: "15px", background: "white", border: "1px solid #ff4d4f", color: "#ff4d4f", fontSize: "16px", cursor: "pointer", borderRadius: "8px" }}
            >
              🗑️ Elimina Modello
            </button>

            <button 
              onClick={() => setActiveTemplate(null)} 
              style={{ display: "block", width: "100%", padding: "10px", background: "none", border: "none", color: "#6b7280", fontSize: "14px", cursor: "pointer", marginTop: "0.5rem" }}
            >
              Annulla
            </button>
          </div>
        </div>
      )}
    </s-page>
  );
}