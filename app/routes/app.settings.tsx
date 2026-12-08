import { useState } from "react";
import { Form, useLoaderData, useActionData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const emailSettings = await prisma.emailSettings.findUnique({ where: { shop: session.shop } });
  return { emailSettings };
};

export const action = async ({ request }: any) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const fromEmail = formData.get("fromEmail") as string;
  const apiKey = formData.get("apiKey") as string;

  await prisma.emailSettings.upsert({
    where: { shop: session.shop },
    update: { fromEmail, apiKey },
    create: { shop: session.shop, fromEmail, apiKey },
  });

  return { success: true };
};

export default function SettingsPage() {
  const { emailSettings } = useLoaderData() as any;
  const actionData = useActionData() as any;
  const [fromEmail, setFromEmail] = useState(emailSettings?.fromEmail || "");
  const [apiKey, setApiKey] = useState(emailSettings?.apiKey || "");

  return (
    <s-page heading="Impostazioni Email">
      <Form method="post">
        <s-section heading="Configura il tuo servizio di invio">
          <s-paragraph>
            Inserisci i dettagli del tuo provider email (es. Resend, SendGrid).
          </s-paragraph>

          <s-text-field
            label="Email del mittente"
            name="fromEmail"
            value={fromEmail}
            onChange={(e: any) => setFromEmail(e.target.value)}
            details="L'indirizzo da cui i tuoi clienti riceveranno le email."
          />

          <s-password-field
            label="API Key del servizio"
            name="apiKey"
            value={apiKey}
            onChange={(e: any) => setApiKey(e.target.value)}
            details="La chiave segreta fornita dal tuo provider (es. Resend)."
          />

          <s-button variant="primary" type="submit">
            Salva Impostazioni
          </s-button>

          {actionData?.success && (
            <s-banner tone="success">
              Impostazioni salvate con successo!
            </s-banner>
          )}
        </s-section>
      </Form>
    </s-page>
  );
}