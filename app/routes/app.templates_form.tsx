import { useState, useEffect } from "react";
import { useNavigate, useLoaderData, Form, useActionData, redirect, Link } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

type BlockType = 'logo' | 'text' | 'products' | 'footer';

interface Block {
  id: number;
  type: BlockType;
  content: string;
  styles: { textAlign: 'left' | 'center' | 'right'; fontSize: string; width: string; };
  footerData?: { address: string; instagram: string; facebook: string; website: string; whatsapp: string; tiktok: string; };
}

export const loader = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  if (id) {
    const template = await prisma.emailTemplate.findFirst({
      where: { id: Number(id), shop: session.shop },
    });
    if (template) {
      return { template, blocks: JSON.parse(template.htmlBody) };
    }
  }
  return { template: null, blocks: [] };
};

export const action = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  
  const id = formData.get("id");
  const name = formData.get("templateName");
  const subject = formData.get("subject");
  const blocksJson = formData.get("blocks");

  if (!name || !subject) return { error: "Nome e Oggetto sono obbligatori." };

  try {
    if (id) {
      await prisma.emailTemplate.update({
        where: { id: Number(id) },
        data: { name: name as string, subject: subject as string, htmlBody: blocksJson as string },
      });
    } else {
      await prisma.emailTemplate.create({
        data: { shop: session.shop, name: name as string, subject: subject as string, htmlBody: blocksJson as string },
      });
    }
    return redirect("/app/templates");
  } catch (error) {
    return { error: "Errore durante il salvataggio. Riprova." };
  }
};

export default function TemplateFormPage() {
  const { template, blocks: initialBlocks } = useLoaderData() as any;
  const actionData = useActionData() as any;
  const navigate = useNavigate();

  const [templateName, setTemplateName] = useState(template?.name || "");
  const [subject, setSubject] = useState(template?.subject || "");
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks || []);
  const [selectedBlockId, setSelectedBlockId] = useState<number | null>(null);

  useEffect(() => {
    if (template) {
      setTemplateName(template.name);
      setSubject(template.subject);
      setBlocks(JSON.parse(template.htmlBody));
    }
  }, [template]);

  const addBlock = (type: BlockType) => {
    const newBlock: Block = {
      id: Date.now(),
      type,
      content: type === 'text' ? 'Scrivi qui il tuo testo...' : '',
      styles: { textAlign: 'left', fontSize: '16px', width: type === 'products' ? '150px' : '200px' },
    };
    if (type === 'footer') newBlock.footerData = { address: '', instagram: '', facebook: '', website: '', whatsapp: '', tiktok: '' };
    setBlocks([...blocks, newBlock]);
    setSelectedBlockId(newBlock.id);
  };

  const updateBlock = (id: number, updates: Partial<Block>) => {
    setBlocks(blocks.map(b => b.id === id ? { ...b, ...updates } : b));
  };

  const updateFooterData = (id: number, field: string, value: string) => {
    setBlocks(blocks.map(b => {
      if (b.id === id && b.footerData) return { ...b, footerData: { ...b.footerData, [field]: value } };
      return b;
    }));
  };

  const handleSelectShopifyImage = async (blockId: number) => {
    try {
      const activity = await (window as any).shopify.intents.invoke('pick:shopify/File');
      const response = await activity.complete;
      if (response.code === 'ok' && response.data.ids && response.data.ids.length > 0) {
        const fileId = response.data.ids[0];
        const res = await fetch(`/api/get-file-url?id=${fileId}`);
        const data = (await res.json()) as { url?: string };
        if (data.url) {
          updateBlock(blockId, { content: data.url });
        }
        else alert("Impossibile ottenere l'URL dell'immagine.");
      }
    } catch (error) { alert("Errore durante la selezione dell'immagine."); }
  };

  const handleSelectProducts = async (blockId: number) => {
    try {
      const selected = await (window as any).shopify.resourcePicker({ type: 'product', multiple: true, action: 'add' });
      if (selected && selected.length > 0) updateBlock(blockId, { content: JSON.stringify(selected) });
    } catch (error) { console.error("Errore selezione prodotti:", error); }
  };

  const selectedBlock = blocks.find(b => b.id === selectedBlockId);

  const getMapImageUrl = (address: string) => {
    if (!address) return '';
    return "https://cdn-icons-png.flaticon.com/512/854/854878.png";
  };

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      
      {/* COLONNA SINISTRA */}
      <div style={{ width: "300px", borderRight: "1px solid #e1e3e5", backgroundColor: "#f9fafb", display: "flex", flexDirection: "column", padding: "1rem", overflowY: "auto" }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: "bold", marginBottom: "1rem" }}>Elementi</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <button onClick={() => addBlock('logo')} style={buttonStyle}>🖼️ Aggiungi Logo/Immagine</button>
          <button onClick={() => addBlock('text')} style={buttonStyle}>📝 Aggiungi Testo</button>
          <button onClick={() => addBlock('products')} style={buttonStyle}>🛍️ Aggiungi Prodotti</button>
          <button onClick={() => addBlock('footer')} style={buttonStyle}>⬛ Aggiungi Footer</button>
        </div>

        {selectedBlock && (
          <div style={{ marginTop: "2rem", paddingTop: "1rem", borderTop: "1px solid #e1e3e5" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: "bold", marginBottom: "1rem" }}>Modifica Blocco</h3>
            
            {selectedBlock.type === 'logo' && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <button onClick={() => handleSelectShopifyImage(selectedBlock.id)} style={{ ...buttonStyle, backgroundColor: "#005bd3", color: "white", textAlign: "center" }}>🖼️ Scegli da Shopify</button>
                <label>Larghezza (es. 200px)</label>
                <input type="text" value={selectedBlock.styles.width} onChange={(e) => updateBlock(selectedBlock.id, { styles: { ...selectedBlock.styles, width: e.target.value } })} style={inputStyle}/>
                <label>Allineamento</label>
                <select value={selectedBlock.styles.textAlign} onChange={(e) => updateBlock(selectedBlock.id, { styles: { ...selectedBlock.styles, textAlign: e.target.value as any } })} style={inputStyle}>
                  <option value="left">Sinistra</option><option value="center">Centro</option><option value="right">Destra</option>
                </select>
              </div>
            )}

            {selectedBlock.type === 'text' && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <textarea value={selectedBlock.content} onChange={(e) => updateBlock(selectedBlock.id, { content: e.target.value })} style={{ ...inputStyle, minHeight: "100px" }}/>
                <label>Dimensione Font (es. 16px)</label>
                <input type="text" value={selectedBlock.styles.fontSize} onChange={(e) => updateBlock(selectedBlock.id, { styles: { ...selectedBlock.styles, fontSize: e.target.value } })} style={inputStyle}/>
                <label>Allineamento</label>
                <select value={selectedBlock.styles.textAlign} onChange={(e) => updateBlock(selectedBlock.id, { styles: { ...selectedBlock.styles, textAlign: e.target.value as any } })} style={inputStyle}>
                  <option value="left">Sinistra</option><option value="center">Centro</option><option value="right">Destra</option>
                </select>
              </div>
            )}

            {selectedBlock.type === 'products' && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <button onClick={() => handleSelectProducts(selectedBlock.id)} style={{ ...buttonStyle, backgroundColor: "#005bd3", color: "white" }}>🛍️ Seleziona Prodotti</button>
                <label>Larghezza singolo prodotto (es. 150px)</label>
                <input type="text" value={selectedBlock.styles.width} onChange={(e) => updateBlock(selectedBlock.id, { styles: { ...selectedBlock.styles, width: e.target.value } })} style={inputStyle}/>
                {selectedBlock.content && <p style={{ fontSize: "0.8rem", color: "#10b981" }}>✅ {JSON.parse(selectedBlock.content).length} prodotti</p>}
              </div>
            )}

            {selectedBlock.type === 'footer' && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <p style={{ fontSize: "0.9rem", fontWeight: "bold", marginBottom: "0" }}>Logo Footer</p>
                <button onClick={() => handleSelectShopifyImage(selectedBlock.id)} style={{ ...buttonStyle, backgroundColor: "#005bd3", color: "white", textAlign: "center" }}>🖼️ Scegli da Shopify</button>
                <p style={{ fontSize: "0.9rem", fontWeight: "bold", marginTop: "10px", marginBottom: "0" }}>Indirizzo (per la mappa)</p>
                <input type="text" placeholder="Es. Via Roma 1, Milano" value={selectedBlock.footerData?.address || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'address', e.target.value)} style={inputStyle} />
                <p style={{ fontSize: "0.9rem", fontWeight: "bold", marginTop: "10px", marginBottom: "0" }}>Social Network</p>
                <input type="text" placeholder="Instagram" value={selectedBlock.footerData?.instagram || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'instagram', e.target.value)} style={inputStyle} />
                <input type="text" placeholder="Facebook" value={selectedBlock.footerData?.facebook || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'facebook', e.target.value)} style={inputStyle} />
                <input type="text" placeholder="Sito Web" value={selectedBlock.footerData?.website || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'website', e.target.value)} style={inputStyle} />
                <input type="text" placeholder="WhatsApp" value={selectedBlock.footerData?.whatsapp || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'whatsapp', e.target.value)} style={inputStyle} />
                <input type="text" placeholder="TikTok" value={selectedBlock.footerData?.tiktok || ''} onChange={(e) => updateFooterData(selectedBlock.id, 'tiktok', e.target.value)} style={inputStyle} />
              </div>
            )}
            
            <button onClick={() => { setBlocks(blocks.filter(b => b.id !== selectedBlock.id)); setSelectedBlockId(null); }} style={{ ...buttonStyle, marginTop: "1rem", color: "red", borderColor: "red" }}>🗑️ Rimuovi Blocco</button>
          </div>
        )}
        <div style={{ marginTop: "auto", paddingTop: "1rem", borderTop: "1px solid #e1e3e5" }}>
          <button onClick={() => navigate("/app/templates")} style={{...buttonStyle, backgroundColor: "#e1e3e5", color: "#333"}}>Torna Indietro</button>
        </div>
      </div>

      {/* COLONNA DESTRA */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", backgroundColor: "#e5e7eb" }}>
        
        <Form method="post" style={{ padding: "1rem", backgroundColor: "white", borderBottom: "1px solid #e1e3e5" }}>
          <div style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
            <input type="text" name="templateName" placeholder="Nome del modello" value={templateName} onChange={(e) => setTemplateName(e.target.value)} style={inputStyle} required />
            <input type="text" name="subject" placeholder="Oggetto email" value={subject} onChange={(e) => setSubject(e.target.value)} style={inputStyle} required />
          </div>
          
          <input type="hidden" name="id" value={template?.id || ""} />
          <input type="hidden" name="blocks" value={JSON.stringify(blocks)} />

          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <button type="submit" style={{...buttonStyle, backgroundColor: "#000", color: "#fff", width: "auto", padding: "10px 20px"}}>
              {template ? "Salva Modifiche" : "Salva Modello"}
            </button>
            {actionData?.error && <p style={{ color: "red", fontSize: "0.9rem", margin: 0 }}>{actionData.error}</p>}
          </div>
        </Form>

        <div style={{ flex: 1, overflowY: "auto", padding: "2rem", display: "flex", justifyContent: "center", alignItems: "flex-start" }}>
          <div style={{ width: "100%", maxWidth: "600px", backgroundColor: "white", minHeight: "500px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", borderRadius: "8px", padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "2rem" }}>
            
            {blocks.length === 0 && <div style={{ textAlign: "center", color: "#9ca3af", marginTop: "3rem" }}><p>Aggiungi un elemento dalla barra di sinistra per iniziare.</p></div>}

            {blocks.map((block) => (
              <div key={block.id} onClick={() => setSelectedBlockId(block.id)} style={{ padding: "1rem", border: selectedBlockId === block.id ? "2px solid #005bd3" : "1px dashed transparent", cursor: "pointer", textAlign: block.styles.textAlign }}>
                
                {block.type === 'logo' && block.content && <img src={block.content} alt="Logo" style={{ width: block.styles.width, maxWidth: "100%" }} />}
                {block.type === 'logo' && !block.content && <p style={{ color: "#9ca3af", margin: 0 }}>[Clicca per selezionare un'immagine]</p>}

                {block.type === 'text' && <p style={{ margin: 0, fontSize: block.styles.fontSize }}>{block.content}</p>}

                {block.type === 'products' && (
                  <div style={{ padding: "1rem", backgroundColor: "#f9fafb", borderRadius: "8px" }}>
                    {block.content ? (
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${block.styles.width || '150px'}, 1fr))`, gap: "1rem" }}>
                        {JSON.parse(block.content).map((product: any) => {
                          return (
                            <div key={product.id} style={{ textDecoration: "none", color: "inherit", display: "block", textAlign: "center" }}>
                              {product.images && product.images[0] && <img src={product.images[0].originalSrc} alt={product.title} style={{ width: "100%", borderRadius: "4px", marginBottom: "0.5rem" }} />}
                              <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: "bold", color: "#005bd3" }}>{product.title}</p>
                              {product.variants && product.variants[0] && <p style={{ margin: 0, fontSize: "0.75rem", color: "#6b7280" }}>{product.variants[0].price} €</p>}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ textAlign: "center", color: "#9ca3af" }}><p style={{ margin: 0, fontWeight: "bold" }}>🛍️ Area Prodotti</p><p style={{ margin: 0, fontSize: "0.8rem" }}>Clicca su "Seleziona Prodotti" a sinistra.</p></div>
                    )}
                  </div>
                )}

                {block.type === 'footer' && block.footerData && (
                  <div style={{ backgroundColor: "#111111", color: "white", padding: "2rem", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", textAlign: "left" }}>
                    <div style={{ width: "40%" }}>
                      {block.content ? <img src={block.content} alt="Logo Footer" style={{ width: "120px", marginBottom: "1rem" }} /> : <div style={{ width: "120px", height: "40px", backgroundColor: "#333", marginBottom: "1rem", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem" }}>Scegli Logo</div>}
                      <p style={{ fontSize: "0.8rem", color: "#9ca3af", margin: "0 0 5px 0" }}>Seguici sui social</p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", width: "30%" }}>
                      {block.footerData.instagram && <a href={`https://instagram.com/${block.footerData.instagram.replace('@','')}`} style={{ color: "white", textDecoration: "none", fontSize: "0.9rem" }}>📸 Instagram</a>}
                      {block.footerData.facebook && <a href={block.footerData.facebook.includes('http') ? block.footerData.facebook : `https://facebook.com/${block.footerData.facebook}`} style={{ color: "white", textDecoration: "none", fontSize: "0.9rem" }}>📘 Facebook</a>}
                      {block.footerData.website && <a href={block.footerData.website.includes('http') ? block.footerData.website : `https://${block.footerData.website}`} style={{ color: "white", textDecoration: "none", fontSize: "0.9rem" }}>🌐 Sito Web</a>}
                      {block.footerData.whatsapp && <a href={`https://wa.me/${block.footerData.whatsapp.replace(/\s/g, '')}`} style={{ color: "white", textDecoration: "none", fontSize: "0.9rem" }}>💬 WhatsApp</a>}
                      {block.footerData.tiktok && <a href={`https://tiktok.com/@${block.footerData.tiktok.replace('@','')}`} style={{ color: "white", textDecoration: "none", fontSize: "0.9rem" }}>🎵 TikTok</a>}
                    </div>
                    <div style={{ width: "25%" }}>
                      {block.footerData.address ? (
                        <a href={`https://maps.google.com/?q=${encodeURIComponent(block.footerData.address)}`} target="_blank" rel="noreferrer">
                          <img src={getMapImageUrl(block.footerData.address)} alt="Mappa" style={{ width: "100%", borderRadius: "4px", border: "1px solid #333" }} />
                        </a>
                      ) : (
                        <div style={{ width: "100%", height: "100px", backgroundColor: "#333", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", textAlign: "center", padding: "5px" }}>Inserisci indirizzo per la mappa</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const buttonStyle = { padding: "10px 15px", backgroundColor: "white", border: "1px solid #d1d5db", borderRadius: "6px", cursor: "pointer", textAlign: "left" as const, fontSize: "0.95rem", fontWeight: "500", width: "100%" };
const inputStyle = { padding: "10px", border: "1px solid #d1d5db", borderRadius: "6px", width: "100%", fontSize: "1rem" };