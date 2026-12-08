import { login } from "../shopify.server";
import { redirect } from "react-router";

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  
  // Se c'è il parametro shop, l'utente è già autenticato: 
  // reindirizziamo alla Dashboard invece di mostrare il login.
  if (shop) {
    return redirect("/app");
  }

  // Altrimenti, mostriamo la pagina di login standard
  return login(request);
};

export default function AuthLogin() {
  // Questo componente non verrà mai renderizzato se il loader fa redirect
  return null;
}