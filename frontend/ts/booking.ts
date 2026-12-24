import { apiRequest, downloadPdf, getCurrentUser, getToken } from "./api.js";

interface DoctorProfile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  specialty: string;
  description: string;
  consultationPrice: number;
  isAvailable: boolean;
}

interface Slot {
  id: string;
  doctorId: string;
  startAt: string;
  endAt: string;
  status: "available" | "booked" | "unavailable";
}

interface AppointmentPublic {
  id: string;
  doctorName: string;
  doctorSpecialty: string;
  patientName: string;
  startAt: string;
  endAt: string;
  status: string;
  confirmationCode: string;
}

interface DoctorResponse {
  success: boolean;
  doctor: DoctorProfile;
}

interface AvailabilityResponse {
  success: boolean;
  slots: Slot[];
}

interface BookResponse {
  success: boolean;
  message: string;
  appointment: AppointmentPublic;
}

let currentDoctorId: string | null = null;
let selectedSlot: Slot | null = null;

function getInitials(name: string): string {
  const cleaned = name.replace(/^Dr\.\s*/i, "").trim();
  const parts = cleaned.split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

function updateNavForSession(): void {
  const navLinks = document.getElementById("nav-links");
  const user = getCurrentUser();
  if (!navLinks || !user) return;

  const dashboardUrl =
    user.role === "admin"
      ? "/pages/admin-dashboard.html"
      : user.role === "doctor"
      ? "/pages/doctor-dashboard.html"
      : "/pages/patient-dashboard.html";

  navLinks.innerHTML = `
    <a href="/">Accueil</a>
    <a href="/pages/doctors.html">Médecins</a>
    <a href="${dashboardUrl}" class="btn btn-secondary nav-btn">Mon espace</a>
  `;
}

function showMessage(message: string, type: "error" | "success"): void {
  const el = document.getElementById("booking-message");
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${type} visible`;
}

function clearMessage(): void {
  const el = document.getElementById("booking-message");
  if (!el) return;
  el.textContent = "";
  el.className = "alert";
}

function formatDateHeading(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderDoctorSummary(doctor: DoctorProfile): void {
  const summary = document.getElementById("doctor-summary");
  if (!summary) return;

  summary.innerHTML = "";

  const header = document.createElement("div");
  header.className = "detail-header";

  const titleGroup = document.createElement("div");
  titleGroup.className = "detail-title-group";

  const avatar = document.createElement("span");
  avatar.className = "avatar avatar-lg";
  avatar.textContent = getInitials(doctor.fullName);

  const titleWrap = document.createElement("div");
  const name = document.createElement("h1");
  name.style.fontSize = "1.4rem";
  name.style.fontWeight = "800";
  name.textContent = doctor.fullName;
  const spec = document.createElement("p");
  spec.className = "doctor-specialty";
  spec.textContent = doctor.specialty;
  titleWrap.append(name, spec);
  titleGroup.append(avatar, titleWrap);

  const badge = document.createElement("span");
  badge.className = `status-badge ${doctor.isAvailable ? "status-ok" : "status-error"}`;
  badge.textContent = doctor.isAvailable ? "Disponible" : "Indisponible";

  header.append(titleGroup, badge);

  const desc = document.createElement("p");
  desc.className = "muted";
  desc.textContent = doctor.description;

  const grid = document.createElement("div");
  grid.className = "detail-grid";

  const details: [string, string][] = [
    ["Tarif de consultation", `${doctor.consultationPrice} DH`],
    ["Téléphone", doctor.phone],
    ["E-mail", doctor.email],
  ];

  for (const [label, value] of details) {
    const cell = document.createElement("div");
    cell.className = "detail-item";
    const small = document.createElement("small");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    cell.append(small, strong);
    grid.appendChild(cell);
  }

  summary.append(header, desc, grid);
}

function renderConfirmationCard(appointment: AppointmentPublic): void {
  const card = document.getElementById("confirmation-card");
  if (!card) return;

  card.style.display = "block";
  card.innerHTML = "";

  const header = document.createElement("div");
  header.className = "status-header";

  const info = document.createElement("div");
  const title = document.createElement("h2");
  title.style.color = "var(--color-success-text)";
  title.style.fontSize = "1.2rem";
  title.textContent = "Rendez-vous confirmé avec succès !";

  const code = document.createElement("p");
  code.style.marginTop = "8px";
  const label = document.createElement("strong");
  label.textContent = "Code de confirmation : ";
  const codePill = document.createElement("span");
  codePill.className = "confirmation-code-pill";
  codePill.textContent = appointment.confirmationCode;
  code.append(label, codePill);

  const details = document.createElement("p");
  details.className = "muted";
  details.style.marginTop = "8px";
  details.textContent = `${appointment.doctorName} (${appointment.doctorSpecialty}) — ${formatDateHeading(appointment.startAt)} de ${formatTime(appointment.startAt)} à ${formatTime(appointment.endAt)}`;

  info.append(title, code, details);

  const actions = document.createElement("div");
  actions.className = "status-actions";

  const pdfBtn = document.createElement("button");
  pdfBtn.type = "button";
  pdfBtn.className = "btn btn-primary";
  pdfBtn.textContent = "Télécharger le PDF";
  pdfBtn.addEventListener("click", async () => {
    pdfBtn.disabled = true;
    pdfBtn.textContent = "Génération...";
    try {
      await downloadPdf(
        `/api/appointments/${encodeURIComponent(appointment.id)}/pdf`,
        `confirmation-${appointment.confirmationCode}.pdf`
      );
    } catch (error) {
      showMessage(
        error instanceof Error
          ? error.message
          : "Impossible de télécharger le PDF.",
        "error"
      );
    } finally {
      pdfBtn.disabled = false;
      pdfBtn.textContent = "Télécharger le PDF";
    }
  });

  const dashboardBtn = document.createElement("a");
  dashboardBtn.className = "btn btn-outline";
  dashboardBtn.href = "/pages/patient-dashboard.html";
  dashboardBtn.textContent = "Voir mes RDV";

  actions.append(pdfBtn, dashboardBtn);
  header.append(info, actions);
  card.appendChild(header);
  card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function updateSelectedBar(): void {
  const bar = document.getElementById("booking-action-bar");
  const label = document.getElementById("selected-slot-label");
  if (!bar || !label) return;

  if (!selectedSlot) {
    bar.style.display = "none";
    return;
  }

  bar.style.display = "flex";
  label.textContent = `Créneau : ${formatDateHeading(selectedSlot.startAt)} • ${formatTime(selectedSlot.startAt)} - ${formatTime(selectedSlot.endAt)}`;
}

function renderSlots(slots: Slot[]): void {
  const container = document.getElementById("slots-container");
  const subtitle = document.getElementById("slots-subtitle");
  if (!container) return;

  container.innerHTML = "";
  selectedSlot = null;
  updateSelectedBar();

  if (slots.length === 0) {
    if (subtitle) {
      subtitle.textContent = "Aucun créneau disponible pour le moment.";
    }
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent =
      "Ce médecin n'a pas de créneaux disponibles actuellement. Revenez bientôt.";
    container.appendChild(empty);
    return;
  }

  if (subtitle) {
    subtitle.textContent = `${slots.length} créneau(x) disponible(s). Choisissez une heure puis confirmez.`;
  }

  const groups = new Map<string, Slot[]>();
  for (const slot of slots) {
    const dayKey = new Date(slot.startAt).toISOString().slice(0, 10);
    const list = groups.get(dayKey) || [];
    list.push(slot);
    groups.set(dayKey, list);
  }

  const allButtons: HTMLButtonElement[] = [];

  for (const daySlots of groups.values()) {
    const first = daySlots[0];
    if (!first) continue;

    const groupDiv = document.createElement("div");
    groupDiv.className = "slot-group";

    const heading = document.createElement("h3");
    heading.className = "slot-group-title";
    heading.textContent = formatDateHeading(first.startAt);

    const slotGrid = document.createElement("div");
    slotGrid.className = "slot-grid";

    for (const slot of daySlots) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline slot-pill";
      btn.textContent = `${formatTime(slot.startAt)} - ${formatTime(slot.endAt)}`;
      allButtons.push(btn);

      btn.addEventListener("click", () => {
        clearMessage();
        selectedSlot = slot;
        for (const other of allButtons) {
          other.className = "btn btn-outline slot-pill";
        }
        btn.className = "btn btn-primary slot-pill";
        updateSelectedBar();
      });

      slotGrid.appendChild(btn);
    }

    groupDiv.append(heading, slotGrid);
    container.appendChild(groupDiv);
  }
}

async function loadSlots(): Promise<void> {
  if (!currentDoctorId) return;
  const slotsRes = await apiRequest<AvailabilityResponse>(
    `/api/doctors/${encodeURIComponent(currentDoctorId)}/availability`
  );
  renderSlots(slotsRes.slots);
}

async function handleConfirmBooking(): Promise<void> {
  if (!selectedSlot) return;

  const user = getCurrentUser();
  if (!getToken() || !user) {
    showMessage(
      "Veuillez vous connecter en tant que patient pour confirmer ce rendez-vous.",
      "error"
    );
    setTimeout(() => {
      window.location.href = "/pages/login.html";
    }, 900);
    return;
  }

  if (user.role !== "patient") {
    showMessage(
      "Seuls les comptes patients peuvent réserver un rendez-vous.",
      "error"
    );
    return;
  }

  const confirmBtn = document.getElementById(
    "confirm-booking-btn"
  ) as HTMLButtonElement | null;
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Réservation...";
  }

  try {
    const res = await apiRequest<BookResponse>("/api/appointments", {
      method: "POST",
      body: JSON.stringify({ slotId: selectedSlot.id }),
    });

    showMessage(res.message, "success");
    renderConfirmationCard(res.appointment);
    await loadSlots();
  } catch (error) {
    showMessage(
      error instanceof Error
        ? error.message
        : "Impossible de réserver ce créneau.",
      "error"
    );
    await loadSlots();
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Confirmer le rendez-vous";
    }
  }
}

async function initBookingPage(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  currentDoctorId = params.get("doctorId");

  if (!currentDoctorId) {
    showMessage("Aucun médecin sélectionné. Veuillez choisir un médecin.", "error");
    return;
  }

  const confirmBtn = document.getElementById("confirm-booking-btn");
  if (confirmBtn) {
    confirmBtn.addEventListener("click", () => {
      void handleConfirmBooking();
    });
  }

  try {
    const [doctorRes, slotsRes] = await Promise.all([
      apiRequest<DoctorResponse>(
        `/api/doctors/${encodeURIComponent(currentDoctorId)}`
      ),
      apiRequest<AvailabilityResponse>(
        `/api/doctors/${encodeURIComponent(currentDoctorId)}/availability`
      ),
    ]);

    renderDoctorSummary(doctorRes.doctor);
    renderSlots(slotsRes.slots);
  } catch (error) {
    showMessage(
      error instanceof Error
        ? error.message
        : "Impossible de charger les créneaux disponibles.",
      "error"
    );
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateNavForSession();
  void initBookingPage();
});
