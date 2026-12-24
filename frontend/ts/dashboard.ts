import { apiRequest, clearSession, downloadPdf, getToken } from "./api.js";
import type { PublicUser, UserRole } from "./api.js";

interface Appointment {
  id: string;
  patientName: string;
  patientEmail: string;
  doctorName: string;
  doctorSpecialty: string;
  startAt: string;
  endAt: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  confirmationCode: string;
}

interface Slot {
  id: string;
  doctorId: string;
  startAt: string;
  endAt: string;
  status: "available" | "booked" | "unavailable";
}

interface DoctorProfile {
  id: string;
  userId: string;
  fullName: string;
  specialty: string;
}

interface Statistics {
  totalUsers: number;
  totalPatients: number;
  totalDoctors: number;
  totalAdmins: number;
  totalAppointments: number;
  appointmentsByStatus: {
    pending: number;
    confirmed: number;
    cancelled: number;
    completed: number;
  };
  availableSlots: number;
  bookedSlots: number;
}

interface ChartBar {
  label: string;
  value: number;
}

const APPT_STATUS_LABELS: Record<Appointment["status"], string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  cancelled: "Annulé",
  completed: "Terminé",
};

const SLOT_STATUS_LABELS: Record<Slot["status"], string> = {
  available: "Disponible",
  booked: "Réservé",
  unavailable: "Indisponible",
};

const ROLE_LABELS: Record<UserRole, string> = {
  patient: "Patient",
  doctor: "Médecin",
  admin: "Administrateur",
};

const AVATAR_CLASSES = ["", "avatar-lilac", "avatar-teal", "avatar-rose", "avatar-emerald"];
const MONTH_LABELS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];

// Calendar & search state
let calendarCursor = new Date();
let selectedDayKey: string | null = null;
let calendarAppointments: Appointment[] = [];
let calendarDisplayMode: "patient" | "doctor" | "admin" = "patient";
let currentSearchQuery = "";
let analyticsMode: "status" | "months" = "months";

function getInitials(name: string): string {
  const cleaned = name.replace(/^Dr\.\s*/i, "").trim();
  const parts = cleaned.split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

function createAvatar(name: string, index: number, sizeClass = "avatar-sm"): HTMLSpanElement {
  const span = document.createElement("span");
  const color = AVATAR_CLASSES[index % AVATAR_CLASSES.length] || "";
  span.className = `avatar ${color} ${sizeClass}`.trim();
  span.textContent = getInitials(name);
  return span;
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function showMessage(message: string, type: "error" | "success"): void {
  const el = document.getElementById("dashboard-message");
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${type} visible`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(startIso: string, endIso: string): string {
  return `${formatDate(startIso)} • ${formatTime(startIso)}-${formatTime(endIso)}`;
}

function createBadge(text: string, cssClass: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = `status-badge ${cssClass}`;
  span.textContent = text;
  return span;
}

function appendEmptyRow(tbody: HTMLElement, colSpan: number, text: string): void {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colSpan;
  td.className = "muted";
  td.textContent = text;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setupShellUi(): void {
  // Current date pill
  setText(
    "topbar-date",
    new Date().toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );

  // Logout
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      clearSession();
      window.location.href = "/pages/login.html";
    });
  }

  // Mobile sidebar drawer
  const toggle = document.getElementById("menu-toggle");
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const closeDrawer = () => {
    sidebar?.classList.remove("open");
    backdrop?.classList.remove("open");
  };
  toggle?.addEventListener("click", () => {
    sidebar?.classList.toggle("open");
    backdrop?.classList.toggle("open");
  });
  backdrop?.addEventListener("click", closeDrawer);

  // Calendar navigation buttons
  document.getElementById("cal-prev")?.addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
    renderCalendar();
  });
  document.getElementById("cal-next")?.addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
    renderCalendar();
  });
  document.getElementById("cal-clear-filter")?.addEventListener("click", () => {
    selectedDayKey = null;
    renderCalendar();
    renderRailFeed();
  });
}

function renderAvatarStack(names: string[]): void {
  const container = document.getElementById("kpi-avatar-stack");
  if (!container) return;
  container.innerHTML = "";

  const uniqueNames = Array.from(new Set(names.filter(Boolean)));
  const shown = uniqueNames.slice(0, 3);
  shown.forEach((name, idx) => {
    container.appendChild(createAvatar(name, idx));
  });

  if (uniqueNames.length > 3) {
    const more = document.createElement("span");
    more.className = "avatar-stack-count";
    more.textContent = `+${uniqueNames.length - 3}`;
    container.appendChild(more);
  } else if (uniqueNames.length === 0) {
    const hint = document.createElement("span");
    hint.className = "muted";
    hint.style.fontSize = "0.82rem";
    hint.textContent = "Aucune donnée récente";
    container.appendChild(hint);
  }
}

function renderLilacList(
  items: { text: string; pill: string; done?: boolean }[]
): void {
  const list = document.getElementById("lilac-list");
  if (!list) return;
  list.innerHTML = "";

  for (const item of items) {
    const li = document.createElement("li");
    li.className = "lilac-item";

    const check = document.createElement("span");
    check.className = `lilac-check${item.done ? " done" : ""}`;
    check.textContent = item.done ? "✓" : "•";

    const text = document.createElement("span");
    text.textContent = item.text;

    const pill = document.createElement("span");
    pill.className = "lilac-pill";
    pill.textContent = item.pill;

    li.append(check, text, pill);
    list.appendChild(li);
  }
}

/* ==========================================================
   Analytics Pill-Bar Chart (100% Real Data)
   ========================================================== */
function buildBars(appointments: Appointment[]): ChartBar[] {
  if (analyticsMode === "status") {
    const counts = { confirmed: 0, completed: 0, pending: 0, cancelled: 0 };
    for (const a of appointments) {
      counts[a.status] += 1;
    }
    return [
      { label: "Confirmés", value: counts.confirmed },
      { label: "Terminés", value: counts.completed },
      { label: "En attente", value: counts.pending },
      { label: "Annulés", value: counts.cancelled },
    ];
  }

  // Monthly distribution for the current year (6-month window centered on current month)
  const countsByMonth = new Array<number>(12).fill(0);
  const currentYear = new Date().getFullYear();
  for (const a of appointments) {
    const d = new Date(a.startAt);
    if (d.getFullYear() === currentYear) {
      const monthIdx = d.getMonth();
      countsByMonth[monthIdx] = (countsByMonth[monthIdx] || 0) + 1;
    }
  }
  return MONTH_LABELS.map((label, idx) => ({
    label,
    value: countsByMonth[idx] || 0,
  }));
}

function renderAnalytics(appointments: Appointment[]): void {
  const chart = document.getElementById("analytics-chart");
  const tabs = document.getElementById("analytics-tabs");
  const trend = document.getElementById("analytics-trend");
  if (!chart || !tabs) return;

  const bars = buildBars(appointments);
  const maxVal = Math.max(...bars.map((b) => b.value), 1);
  let peakIndex = 0;
  bars.forEach((b, i) => {
    const peakVal = bars[peakIndex]?.value ?? 0;
    if (b.value > peakVal) peakIndex = i;
  });

  if (trend) {
    const activeCount = appointments.filter(
      (a) => a.status === "confirmed" || a.status === "completed"
    ).length;
    const rate =
      appointments.length > 0
        ? Math.round((activeCount / appointments.length) * 100)
        : 0;
    trend.textContent =
      appointments.length > 0 ? `↗ ${rate}% actifs` : "Aucun RDV";
  }

  chart.style.setProperty("--bar-count", String(bars.length));
  chart.innerHTML = "";

  bars.forEach((bar, idx) => {
    const col = document.createElement("div");
    const isActive = idx === peakIndex && bar.value > 0;
    col.className = `chart-col${isActive ? " active" : ""}`;

    const track = document.createElement("div");
    track.className = "chart-track";

    const fill = document.createElement("div");
    fill.className = "chart-fill";
    const heightPct = bar.value > 0 ? Math.max(18, Math.round((bar.value / maxVal) * 100)) : 8;
    fill.style.height = `${heightPct}%`;

    if (isActive || bar.value > 0) {
      const value = document.createElement("span");
      value.className = "chart-value";
      value.textContent = String(bar.value);
      track.appendChild(value);
    }

    track.appendChild(fill);

    const label = document.createElement("span");
    label.className = "chart-label";
    label.textContent = bar.label;

    col.append(track, label);
    chart.appendChild(col);
  });

  tabs.innerHTML = "";
  const options: { id: "months" | "status"; label: string }[] = [
    { id: "months", label: "Par mois" },
    { id: "status", label: "Par statut" },
  ];
  for (const opt of options) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chart-tab${analyticsMode === opt.id ? " active" : ""}`;
    btn.textContent = opt.label;
    btn.addEventListener("click", () => {
      analyticsMode = opt.id;
      renderAnalytics(appointments);
    });
    tabs.appendChild(btn);
  }
}

/* ==========================================================
   Right-Rail Interactive Calendar & Upcoming Feed
   ========================================================== */
function renderCalendar(): void {
  const daysContainer = document.getElementById("cal-days");
  const monthLabel = document.getElementById("cal-month-label");
  if (!daysContainer || !monthLabel) return;

  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  monthLabel.textContent = calendarCursor.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });

  const eventDays = new Set(calendarAppointments.map((a) => toDayKey(new Date(a.startAt))));
  const todayKey = toDayKey(new Date());

  const firstOfMonth = new Date(year, month, 1);
  // Monday-first weekday index (0=Mon .. 6=Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);

  daysContainer.innerHTML = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const key = toDayKey(d);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "calendar-day";
    if (d.getMonth() !== month) btn.classList.add("other-month");
    if (key === todayKey) btn.classList.add("today");
    if (eventDays.has(key)) btn.classList.add("has-event");
    if (selectedDayKey === key) btn.classList.add("selected");
    btn.textContent = String(d.getDate());

    btn.addEventListener("click", () => {
      selectedDayKey = selectedDayKey === key ? null : key;
      renderCalendar();
      renderRailFeed();
    });
    daysContainer.appendChild(btn);
  }
}

function renderRailFeed(): void {
  const feed = document.getElementById("rail-feed");
  const clearBtn = document.getElementById("cal-clear-filter");
  const heading = document.getElementById("rail-feed-heading");
  if (!feed) return;

  feed.innerHTML = "";

  const filtered = selectedDayKey
    ? calendarAppointments.filter((a) => toDayKey(new Date(a.startAt)) === selectedDayKey)
    : calendarAppointments.slice(0, 6);

  if (clearBtn) {
    clearBtn.style.display = selectedDayKey ? "inline-flex" : "none";
  }
  if (heading) {
    heading.textContent = selectedDayKey
      ? `RDV du ${selectedDayKey.split("-").reverse().join("/")}`
      : "Prochains rendez-vous";
  }

  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.style.fontSize = "0.84rem";
    empty.textContent = selectedDayKey
      ? "Aucun rendez-vous ce jour."
      : "Aucun rendez-vous planifié.";
    feed.appendChild(empty);
    return;
  }

  filtered.forEach((appt, idx) => {
    const item = document.createElement("div");
    item.className = "feed-item";

    const displayName =
      calendarDisplayMode === "doctor" ? appt.patientName : appt.doctorName;
    const avatar = createAvatar(displayName, idx, "avatar-sm");

    const info = document.createElement("div");
    info.className = "feed-info";

    const name = document.createElement("p");
    name.className = "feed-name";
    name.textContent = displayName;

    const meta = document.createElement("p");
    meta.className = "feed-meta";
    meta.textContent = `${formatDate(appt.startAt)} • ${formatTime(appt.startAt)}`;

    info.append(name, meta);

    const pdfBtn = document.createElement("button");
    pdfBtn.type = "button";
    pdfBtn.className = "feed-action-btn";
    pdfBtn.title = "Télécharger la confirmation PDF";
    pdfBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
    pdfBtn.addEventListener("click", async () => {
      try {
        await downloadPdf(
          `/api/appointments/${encodeURIComponent(appt.id)}/pdf`,
          `confirmation-${appt.confirmationCode}.pdf`
        );
      } catch (err) {
        showMessage(
          err instanceof Error ? err.message : "Erreur PDF.",
          "error"
        );
      }
    });

    item.append(avatar, info, pdfBtn);
    feed.appendChild(item);
  });
}

async function ensureRole(requiredRole: UserRole): Promise<PublicUser | null> {
  if (!getToken()) {
    window.location.href = "/pages/login.html";
    return null;
  }

  try {
    const res = await apiRequest<{ success: boolean; user: PublicUser }>(
      "/api/auth/me"
    );
    if (res.user.role !== requiredRole) {
      showMessage(
        "Vous n'avez pas accès à cet espace. Redirection...",
        "error"
      );
      const target =
        res.user.role === "admin"
          ? "/pages/admin-dashboard.html"
          : res.user.role === "doctor"
          ? "/pages/doctor-dashboard.html"
          : "/pages/patient-dashboard.html";
      setTimeout(() => {
        window.location.href = target;
      }, 900);
      return null;
    }

    setText("dashboard-title", `Bienvenue, ${res.user.fullName}`);
    setText("sidebar-name", res.user.fullName);
    setText("sidebar-role", ROLE_LABELS[res.user.role]);
    setText("sidebar-avatar", getInitials(res.user.fullName));
    return res.user;
  } catch {
    clearSession();
    window.location.href = "/pages/login.html";
    return null;
  }
}

/* ==========================================================
   PATIENT DASHBOARD
   ========================================================== */
async function initPatientDashboard(): Promise<void> {
  calendarDisplayMode = "patient";
  let allAppointments: Appointment[] = [];

  function renderTable(): void {
    const tbody = document.getElementById("patient-appointments-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const rows = allAppointments.filter((a) => {
      if (!currentSearchQuery) return true;
      return (
        a.doctorName.toLowerCase().includes(currentSearchQuery) ||
        a.doctorSpecialty.toLowerCase().includes(currentSearchQuery) ||
        a.confirmationCode.toLowerCase().includes(currentSearchQuery)
      );
    });

    if (rows.length === 0) {
      appendEmptyRow(
        tbody,
        6,
        currentSearchQuery
          ? "Aucun rendez-vous ne correspond à votre recherche."
          : "Vous n'avez encore aucun rendez-vous."
      );
      return;
    }

    rows.forEach((appt, idx) => {
      const tr = document.createElement("tr");

      const codeTd = document.createElement("td");
      const codeChip = document.createElement("span");
      codeChip.className = "code-chip";
      codeChip.textContent = appt.confirmationCode;
      codeTd.appendChild(codeChip);

      const docTd = document.createElement("td");
      const docWrap = document.createElement("div");
      docWrap.className = "person-cell";
      docWrap.append(createAvatar(appt.doctorName, idx), document.createTextNode(appt.doctorName));
      docTd.appendChild(docWrap);

      const specTd = document.createElement("td");
      specTd.textContent = appt.doctorSpecialty;

      const dateTd = document.createElement("td");
      dateTd.textContent = formatDateTime(appt.startAt, appt.endAt);

      const statusTd = document.createElement("td");
      statusTd.appendChild(
        createBadge(APPT_STATUS_LABELS[appt.status], `badge-${appt.status}`)
      );

      const actionsTd = document.createElement("td");
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "actions-cell";

      const pdfBtn = document.createElement("button");
      pdfBtn.type = "button";
      pdfBtn.className = "btn btn-outline btn-small";
      pdfBtn.textContent = "PDF";
      pdfBtn.addEventListener("click", async () => {
        try {
          await downloadPdf(
            `/api/appointments/${encodeURIComponent(appt.id)}/pdf`,
            `confirmation-${appt.confirmationCode}.pdf`
          );
        } catch (err) {
          showMessage(
            err instanceof Error ? err.message : "Erreur téléchargement PDF.",
            "error"
          );
        }
      });
      actionsWrap.appendChild(pdfBtn);

      if (appt.status === "pending" || appt.status === "confirmed") {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-danger btn-small";
        cancelBtn.textContent = "Annuler";
        cancelBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/appointments/${appt.id}/cancel`, {
              method: "PUT",
            });
            showMessage("Rendez-vous annulé et créneau libéré.", "success");
            await refresh();
          } catch (err) {
            showMessage(
              err instanceof Error ? err.message : "Impossible d'annuler.",
              "error"
            );
          }
        });
        actionsWrap.appendChild(cancelBtn);
      }

      actionsTd.appendChild(actionsWrap);
      tr.append(codeTd, docTd, specTd, dateTd, statusTd, actionsTd);
      tbody.appendChild(tr);
    });
  }

  async function refresh(): Promise<void> {
    const res = await apiRequest<{ success: boolean; appointments: Appointment[] }>(
      "/api/appointments/my"
    );
    allAppointments = res.appointments;
    calendarAppointments = allAppointments;

    const upcoming = allAppointments.filter(
      (a) => (a.status === "confirmed" || a.status === "pending") && new Date(a.startAt) >= new Date()
    );
    const completed = allAppointments.filter((a) => a.status === "completed");
    const cancelled = allAppointments.filter((a) => a.status === "cancelled");

    setText(
      "dashboard-subtitle",
      `Vous avez ${upcoming.length} rendez-vous à venir et ${completed.length} consultation(s) terminée(s).`
    );
    setText("sidebar-count-primary", String(allAppointments.length));
    setText("kpi-hero-number", String(upcoming.length));
    setText("kpi-hero-label", "Rendez-vous à venir");

    renderAvatarStack(allAppointments.map((a) => a.doctorName));
    renderLilacList([
      { text: "Confirmés", pill: String(upcoming.length), done: true },
      { text: "Terminés", pill: String(completed.length), done: true },
      { text: "Annulés", pill: String(cancelled.length), done: false },
    ]);

    renderAnalytics(allAppointments);
    renderCalendar();
    renderRailFeed();
    renderTable();
  }

  document.getElementById("dashboard-search")?.addEventListener("input", (e) => {
    currentSearchQuery = ((e.target as HTMLInputElement).value || "").trim().toLowerCase();
    renderTable();
  });

  await refresh();
}

/* ==========================================================
   DOCTOR DASHBOARD
   ========================================================== */
async function initDoctorDashboard(user: PublicUser): Promise<void> {
  calendarDisplayMode = "doctor";
  const doctorsRes = await apiRequest<{ success: boolean; doctors: DoctorProfile[] }>(
    "/api/doctors"
  );
  const myDoctor = doctorsRes.doctors.find((d) => d.userId === user.id);

  if (!myDoctor) {
    showMessage("Profil médecin introuvable pour ce compte.", "error");
    return;
  }

  setText("sidebar-role", myDoctor.specialty);

  let allSlots: Slot[] = [];
  let allAppointments: Appointment[] = [];

  function renderSlotsTable(): void {
    const tbody = document.getElementById("doctor-slots-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (allSlots.length === 0) {
      appendEmptyRow(tbody, 4, "Aucun créneau créé pour le moment.");
      return;
    }

    for (const slot of allSlots) {
      const tr = document.createElement("tr");

      const dateTd = document.createElement("td");
      dateTd.textContent = formatDate(slot.startAt);

      const timeTd = document.createElement("td");
      timeTd.textContent = `${formatTime(slot.startAt)} - ${formatTime(slot.endAt)}`;

      const statusTd = document.createElement("td");
      const badgeClass =
        slot.status === "available"
          ? "status-ok"
          : slot.status === "booked"
          ? "badge-completed"
          : "status-error";
      statusTd.appendChild(createBadge(SLOT_STATUS_LABELS[slot.status], badgeClass));

      const actionsTd = document.createElement("td");
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "actions-cell";

      if (slot.status !== "booked") {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-outline btn-small";
        const nextStatus = slot.status === "available" ? "unavailable" : "available";
        toggleBtn.textContent = nextStatus === "unavailable" ? "Désactiver" : "Activer";
        toggleBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/availability/${slot.id}`, {
              method: "PUT",
              body: JSON.stringify({ status: nextStatus }),
            });
            showMessage("Créneau mis à jour.", "success");
            await refreshAll();
          } catch (err) {
            showMessage(err instanceof Error ? err.message : "Erreur mise à jour.", "error");
          }
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-danger btn-small";
        deleteBtn.textContent = "Supprimer";
        deleteBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/availability/${slot.id}`, { method: "DELETE" });
            showMessage("Créneau supprimé.", "success");
            await refreshAll();
          } catch (err) {
            showMessage(err instanceof Error ? err.message : "Erreur suppression.", "error");
          }
        });

        actionsWrap.append(toggleBtn, deleteBtn);
      } else {
        const locked = document.createElement("span");
        locked.className = "muted";
        locked.textContent = "Réservé";
        actionsWrap.appendChild(locked);
      }

      actionsTd.appendChild(actionsWrap);
      tr.append(dateTd, timeTd, statusTd, actionsTd);
      tbody.appendChild(tr);
    }
  }

  function renderAppointmentsTable(): void {
    const tbody = document.getElementById("doctor-appointments-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const rows = allAppointments.filter((a) => {
      if (!currentSearchQuery) return true;
      return (
        a.patientName.toLowerCase().includes(currentSearchQuery) ||
        a.confirmationCode.toLowerCase().includes(currentSearchQuery)
      );
    });

    if (rows.length === 0) {
      appendEmptyRow(tbody, 5, "Aucun rendez-vous patient pour le moment.");
      return;
    }

    rows.forEach((appt, idx) => {
      const tr = document.createElement("tr");

      const codeTd = document.createElement("td");
      const codeChip = document.createElement("span");
      codeChip.className = "code-chip";
      codeChip.textContent = appt.confirmationCode;
      codeTd.appendChild(codeChip);

      const patientTd = document.createElement("td");
      const pWrap = document.createElement("div");
      pWrap.className = "person-cell";
      pWrap.append(createAvatar(appt.patientName, idx), document.createTextNode(appt.patientName));
      patientTd.appendChild(pWrap);

      const dateTd = document.createElement("td");
      dateTd.textContent = formatDateTime(appt.startAt, appt.endAt);

      const statusTd = document.createElement("td");
      statusTd.appendChild(
        createBadge(APPT_STATUS_LABELS[appt.status], `badge-${appt.status}`)
      );

      const actionsTd = document.createElement("td");
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "actions-cell";

      const pdfBtn = document.createElement("button");
      pdfBtn.type = "button";
      pdfBtn.className = "btn btn-outline btn-small";
      pdfBtn.textContent = "PDF";
      pdfBtn.addEventListener("click", async () => {
        try {
          await downloadPdf(
            `/api/appointments/${encodeURIComponent(appt.id)}/pdf`,
            `confirmation-${appt.confirmationCode}.pdf`
          );
        } catch (err) {
          showMessage(err instanceof Error ? err.message : "Erreur PDF.", "error");
        }
      });
      actionsWrap.appendChild(pdfBtn);

      if (appt.status === "confirmed" || appt.status === "pending") {
        const doneBtn = document.createElement("button");
        doneBtn.type = "button";
        doneBtn.className = "btn btn-primary btn-small";
        doneBtn.textContent = "Terminer";
        doneBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/appointments/${appt.id}/status`, {
              method: "PUT",
              body: JSON.stringify({ status: "completed" }),
            });
            showMessage("Rendez-vous marqué comme terminé.", "success");
            await refreshAll();
          } catch (err) {
            showMessage(err instanceof Error ? err.message : "Erreur mise à jour.", "error");
          }
        });

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-danger btn-small";
        cancelBtn.textContent = "Annuler";
        cancelBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/appointments/${appt.id}/cancel`, { method: "PUT" });
            showMessage("Rendez-vous annulé.", "success");
            await refreshAll();
          } catch (err) {
            showMessage(err instanceof Error ? err.message : "Erreur annulation.", "error");
          }
        });

        actionsWrap.append(doneBtn, cancelBtn);
      }

      actionsTd.appendChild(actionsWrap);
      tr.append(codeTd, patientTd, dateTd, statusTd, actionsTd);
      tbody.appendChild(tr);
    });
  }

  async function refreshAll(): Promise<void> {
    if (!myDoctor) return;
    const [slotsRes, apptsRes] = await Promise.all([
      apiRequest<{ success: boolean; slots: Slot[] }>(
        `/api/doctors/${encodeURIComponent(myDoctor.id)}/availability?all=true`
      ),
      apiRequest<{ success: boolean; appointments: Appointment[] }>("/api/appointments/my"),
    ]);

    allSlots = slotsRes.slots;
    allAppointments = apptsRes.appointments;
    calendarAppointments = allAppointments;

    const availableSlots = allSlots.filter((s) => s.status === "available").length;
    const confirmedAppts = allAppointments.filter((a) => a.status === "confirmed").length;
    const completedAppts = allAppointments.filter((a) => a.status === "completed").length;

    setText(
      "dashboard-subtitle",
      `${myDoctor.specialty} • ${confirmedAppts} rendez-vous confirmé(s) et ${availableSlots} créneau(x) libre(s).`
    );
    setText("sidebar-count-primary", String(allAppointments.length));
    setText("sidebar-count-secondary", String(availableSlots));
    setText("kpi-hero-number", String(confirmedAppts));
    setText("kpi-hero-label", "Rendez-vous confirmés");

    renderAvatarStack(allAppointments.map((a) => a.patientName));
    renderLilacList([
      { text: "Créneaux libres", pill: String(availableSlots), done: true },
      { text: "Consultations terminées", pill: String(completedAppts), done: true },
      { text: "Total rendez-vous", pill: String(allAppointments.length), done: false },
    ]);

    renderAnalytics(allAppointments);
    renderCalendar();
    renderRailFeed();
    renderSlotsTable();
    renderAppointmentsTable();
  }

  const addForm = document.getElementById("add-slot-form") as HTMLFormElement | null;
  addForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dateInput = document.getElementById("slot-date") as HTMLInputElement;
    const startInput = document.getElementById("slot-start") as HTMLInputElement;
    const endInput = document.getElementById("slot-end") as HTMLInputElement;

    const startAt = new Date(`${dateInput.value}T${startInput.value}:00`);
    const endAt = new Date(`${dateInput.value}T${endInput.value}:00`);

    try {
      await apiRequest("/api/availability", {
        method: "POST",
        body: JSON.stringify({
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
        }),
      });
      showMessage("Créneau ajouté avec succès.", "success");
      addForm.reset();
      await refreshAll();
    } catch (err) {
      showMessage(
        err instanceof Error ? err.message : "Impossible d'ajouter le créneau.",
        "error"
      );
    }
  });

  document.getElementById("dashboard-search")?.addEventListener("input", (e) => {
    currentSearchQuery = ((e.target as HTMLInputElement).value || "").trim().toLowerCase();
    renderAppointmentsTable();
  });

  await refreshAll();
}

/* ==========================================================
   ADMIN DASHBOARD
   ========================================================== */
async function initAdminDashboard(currentAdmin: PublicUser): Promise<void> {
  calendarDisplayMode = "admin";
  let allUsers: PublicUser[] = [];
  let allAppointments: Appointment[] = [];

  function renderStats(s: Statistics): void {
    const grid = document.getElementById("admin-stats-grid");
    if (!grid) return;
    grid.innerHTML = "";

    const cards: [string, string][] = [
      ["Patients", String(s.totalPatients)],
      ["Médecins", String(s.totalDoctors)],
      ["Rendez-vous", String(s.totalAppointments)],
      ["Confirmés", String(s.appointmentsByStatus.confirmed)],
      ["Créneaux libres", String(s.availableSlots)],
    ];

    for (const [label, value] of cards) {
      const card = document.createElement("div");
      card.className = "stat-mini-card";
      const lbl = document.createElement("p");
      lbl.className = "stat-label";
      lbl.textContent = label;
      const val = document.createElement("p");
      val.className = "stat-value";
      val.textContent = value;
      card.append(lbl, val);
      grid.appendChild(card);
    }

    setText(
      "dashboard-subtitle",
      `${s.totalUsers} compte(s) inscrit(s) • ${s.totalAppointments} rendez-vous enregistrés sur la plateforme.`
    );
    setText("sidebar-count-primary", String(s.totalAppointments));
    setText("sidebar-count-secondary", String(s.totalUsers));
    setText("kpi-hero-number", String(s.totalUsers));
    setText("kpi-hero-label", "Utilisateurs inscrits");

    renderLilacList([
      { text: "Rendez-vous confirmés", pill: String(s.appointmentsByStatus.confirmed), done: true },
      { text: "Créneaux réservés", pill: String(s.bookedSlots), done: true },
      { text: "Créneaux disponibles", pill: String(s.availableSlots), done: false },
    ]);
  }

  function renderUsersTable(): void {
    const tbody = document.getElementById("admin-users-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const rows = allUsers.filter((u) => {
      if (!currentSearchQuery) return true;
      return (
        u.fullName.toLowerCase().includes(currentSearchQuery) ||
        u.email.toLowerCase().includes(currentSearchQuery) ||
        ROLE_LABELS[u.role].toLowerCase().includes(currentSearchQuery)
      );
    });

    if (rows.length === 0) {
      appendEmptyRow(tbody, 6, "Aucun utilisateur trouvé.");
      return;
    }

    rows.forEach((u, idx) => {
      const tr = document.createElement("tr");

      const nameTd = document.createElement("td");
      const wrap = document.createElement("div");
      wrap.className = "person-cell";
      wrap.append(createAvatar(u.fullName, idx), document.createTextNode(u.fullName));
      nameTd.appendChild(wrap);

      const emailTd = document.createElement("td");
      emailTd.textContent = u.email;

      const phoneTd = document.createElement("td");
      phoneTd.textContent = u.phone;

      const roleTd = document.createElement("td");
      roleTd.appendChild(createBadge(ROLE_LABELS[u.role], "badge-completed"));

      const statusTd = document.createElement("td");
      statusTd.appendChild(
        createBadge(u.isActive ? "Actif" : "Désactivé", u.isActive ? "status-ok" : "status-error")
      );

      const actionTd = document.createElement("td");
      if (u.id === currentAdmin.id) {
        const selfLabel = document.createElement("span");
        selfLabel.className = "muted";
        selfLabel.textContent = "Votre compte";
        actionTd.appendChild(selfLabel);
      } else {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = u.isActive
          ? "btn btn-danger btn-small"
          : "btn btn-primary btn-small";
        toggleBtn.textContent = u.isActive ? "Désactiver" : "Activer";
        toggleBtn.addEventListener("click", async () => {
          try {
            await apiRequest(`/api/admin/users/${u.id}/status`, {
              method: "PUT",
              body: JSON.stringify({ isActive: !u.isActive }),
            });
            showMessage("Statut du compte mis à jour.", "success");
            await refreshAll();
          } catch (err) {
            showMessage(err instanceof Error ? err.message : "Erreur mise à jour.", "error");
          }
        });
        actionTd.appendChild(toggleBtn);
      }

      tr.append(nameTd, emailTd, phoneTd, roleTd, statusTd, actionTd);
      tbody.appendChild(tr);
    });
  }

  function renderAppointmentsTable(): void {
    const tbody = document.getElementById("admin-appointments-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const rows = allAppointments.filter((a) => {
      if (!currentSearchQuery) return true;
      return (
        a.patientName.toLowerCase().includes(currentSearchQuery) ||
        a.doctorName.toLowerCase().includes(currentSearchQuery) ||
        a.confirmationCode.toLowerCase().includes(currentSearchQuery)
      );
    });

    if (rows.length === 0) {
      appendEmptyRow(tbody, 5, "Aucun rendez-vous enregistré.");
      return;
    }

    for (const appt of rows) {
      const tr = document.createElement("tr");

      const codeTd = document.createElement("td");
      const codeChip = document.createElement("span");
      codeChip.className = "code-chip";
      codeChip.textContent = appt.confirmationCode;
      codeTd.appendChild(codeChip);

      const patientTd = document.createElement("td");
      patientTd.textContent = appt.patientName;

      const doctorTd = document.createElement("td");
      doctorTd.textContent = `${appt.doctorName} (${appt.doctorSpecialty})`;

      const dateTd = document.createElement("td");
      dateTd.textContent = formatDateTime(appt.startAt, appt.endAt);

      const statusTd = document.createElement("td");
      statusTd.appendChild(
        createBadge(APPT_STATUS_LABELS[appt.status], `badge-${appt.status}`)
      );

      tr.append(codeTd, patientTd, doctorTd, dateTd, statusTd);
      tbody.appendChild(tr);
    }
  }

  async function refreshAll(): Promise<void> {
    const [statsRes, usersRes, apptsRes] = await Promise.all([
      apiRequest<{ success: boolean; statistics: Statistics }>("/api/admin/statistics"),
      apiRequest<{ success: boolean; users: PublicUser[] }>("/api/admin/users"),
      apiRequest<{ success: boolean; appointments: Appointment[] }>("/api/admin/appointments"),
    ]);

    allUsers = usersRes.users;
    allAppointments = apptsRes.appointments;
    calendarAppointments = allAppointments;

    renderStats(statsRes.statistics);
    renderAvatarStack(allUsers.map((u) => u.fullName));
    renderAnalytics(allAppointments);
    renderCalendar();
    renderRailFeed();
    renderUsersTable();
    renderAppointmentsTable();
  }

  document.getElementById("dashboard-search")?.addEventListener("input", (e) => {
    currentSearchQuery = ((e.target as HTMLInputElement).value || "").trim().toLowerCase();
    renderUsersTable();
    renderAppointmentsTable();
  });

  await refreshAll();
}

document.addEventListener("DOMContentLoaded", async () => {
  setupShellUi();
  const dashboardType = document.body.dataset.dashboard as UserRole | undefined;
  if (!dashboardType) return;

  const user = await ensureRole(dashboardType);
  if (!user) return;

  try {
    if (dashboardType === "patient") {
      await initPatientDashboard();
    } else if (dashboardType === "doctor") {
      await initDoctorDashboard(user);
    } else if (dashboardType === "admin") {
      await initAdminDashboard(user);
    }
  } catch (error) {
    showMessage(
      error instanceof Error
        ? error.message
        : "Impossible de charger le tableau de bord.",
      "error"
    );
  }
});
