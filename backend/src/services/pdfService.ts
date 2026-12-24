import PDFDocument from "pdfkit";
import type { AppointmentPublic } from "../models/appointment.js";

const STATUS_LABELS: Record<AppointmentPublic["status"], string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  cancelled: "Annulé",
  completed: "Terminé",
};

/**
 * Generates a clean, professional French appointment confirmation PDF
 * and returns it as a Buffer ready to send in an HTTP response.
 */
export function generateAppointmentPdf(
  appointment: AppointmentPublic
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const primaryColor = "#0f6e8c";
    const textColor = "#1c2b36";
    const mutedColor = "#5a6b78";
    const borderColor = "#dce4ea";

    // Header band
    doc.rect(50, 50, 495, 70).fill(primaryColor);
    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(22)
      .text("MediRendez", 70, 68);
    doc
      .font("Helvetica")
      .fontSize(11)
      .text("Cabinet Médical — Confirmation de rendez-vous", 70, 96);

    // Practice info (right side of header)
    doc
      .fontSize(9.5)
      .text("123 Boulevard Mohammed V, Casablanca", 300, 68, {
        width: 225,
        align: "right",
      })
      .text("Tél : 05 22 00 00 01", 300, 84, { width: 225, align: "right" })
      .text("contact@medirendez.ma", 300, 100, { width: 225, align: "right" });

    // Confirmation code box
    const boxY = 148;
    doc
      .roundedRect(50, boxY, 495, 62, 6)
      .fillAndStroke("#f4f7f9", borderColor);
    doc
      .fillColor(mutedColor)
      .font("Helvetica")
      .fontSize(10)
      .text("NUMÉRO DE CONFIRMATION", 70, boxY + 14);
    doc
      .fillColor(primaryColor)
      .font("Helvetica-Bold")
      .fontSize(20)
      .text(appointment.confirmationCode, 70, boxY + 30);

    doc
      .fillColor(mutedColor)
      .font("Helvetica")
      .fontSize(10)
      .text("STATUT", 360, boxY + 14, { width: 165, align: "right" });
    doc
      .fillColor(textColor)
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(STATUS_LABELS[appointment.status], 360, boxY + 32, {
        width: 165,
        align: "right",
      });

    // Helper to draw a key-value row
    const startDate = new Date(appointment.startAt);
    const endDate = new Date(appointment.endAt);
    const dateText = startDate.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const timeText = `${startDate.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    })} - ${endDate.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;

    let currentY = 240;

    function drawSectionTitle(title: string): void {
      doc
        .fillColor(primaryColor)
        .font("Helvetica-Bold")
        .fontSize(12)
        .text(title, 50, currentY);
      currentY += 18;
      doc
        .moveTo(50, currentY)
        .lineTo(545, currentY)
        .strokeColor(borderColor)
        .stroke();
      currentY += 14;
    }

    function drawRow(label: string, value: string): void {
      doc
        .fillColor(mutedColor)
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .text(label, 50, currentY, { width: 170 });
      doc
        .fillColor(textColor)
        .font("Helvetica")
        .fontSize(11)
        .text(value, 225, currentY, { width: 320 });
      currentY += 24;
    }

    // Patient section
    drawSectionTitle("Informations du patient");
    drawRow("Nom complet :", appointment.patientName);
    drawRow("Adresse e-mail :", appointment.patientEmail);

    currentY += 12;

    // Doctor section
    drawSectionTitle("Informations du médecin");
    drawRow("Médecin :", appointment.doctorName);
    drawRow("Spécialité :", appointment.doctorSpecialty);
    drawRow("Tarif de consultation :", `${appointment.consultationPrice} DH`);

    currentY += 12;

    // Appointment details section
    drawSectionTitle("Détails du rendez-vous");
    drawRow("Date :", dateText.charAt(0).toUpperCase() + dateText.slice(1));
    drawRow("Horaire :", timeText);
    drawRow(
      "Réservé le :",
      new Date(appointment.createdAt).toLocaleDateString("fr-FR")
    );

    // Note box
    currentY += 24;
    doc
      .roundedRect(50, currentY, 495, 64, 6)
      .fillAndStroke("#e6f6ef", "#badbcc");
    doc
      .fillColor("#166534")
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text("Informations pratiques", 70, currentY + 14);
    doc
      .font("Helvetica")
      .fontSize(10)
      .text(
        "Merci de vous présenter au cabinet 10 minutes avant l'heure prévue, muni(e) de ce justificatif et de votre pièce d'identité.",
        70,
        currentY + 32,
        { width: 455 }
      );

    // Footer
    doc
      .fillColor(mutedColor)
      .font("Helvetica")
      .fontSize(9)
      .text(
        "Document généré automatiquement par MediRendez — Plateforme de gestion de rendez-vous médicaux.",
        50,
        760,
        { align: "center", width: 495 }
      );

    doc.end();
  });
}
