import nodemailer from 'nodemailer';
import prisma from '../db.server';

export async function sendPromoEmail(shop: string, customerEmail: string, subject: string, htmlContent: string) {
  // 1. Recuperiamo le impostazioni dal database (email e password)
  const settings = await prisma.emailSettings.findUnique({ where: { shop } });
  
  if (!settings || !settings.apiKey || !settings.fromEmail) {
    throw new Error("Configura le impostazioni email prima di inviare.");
  }
  
  // 2. Configuriamo il "trasportatore" SMTP di IONOS
  // Nota: stiamo usando la password salvata nel campo "apiKey" come password della casella email
  const transporter = nodemailer.createTransport({
    host: "smtp.ionos.it", // Server SMTP italiano di IONOS
    port: 465,             // Porta per la connessione sicura SSL
    secure: true,          // true per la porta 465
    auth: {
      user: settings.fromEmail, // La tua email completa (es. info@streetoffonline.it)
      pass: settings.apiKey,    // La password della tua casella email IONOS
    },
  });
  
  // 3. Inviamo l'email
  await transporter.sendMail({
    from: settings.fromEmail,
    to: customerEmail,
    subject: subject,
    html: htmlContent,
  });
}