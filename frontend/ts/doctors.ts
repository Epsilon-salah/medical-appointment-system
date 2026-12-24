import { apiRequest, getCurrentUser } from "./api.js";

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

interface DoctorsResponse {
  success: boolean;
  doctors: DoctorProfile[];
}

interface DoctorResponse {
  success: boolean;
  doctor: DoctorProfile;
}

const AVATAR_CLASSES = ["", "avatar-lilac", "avatar-teal", "avatar-rose", "avatar-emerald"];

let allDoctors: DoctorProfile[] = [];

function getInitials(name: string): string {
  const cleaned = name.replace(/^Dr\.\s*/i, "").trim();
  const parts = cleaned.split(/\s+/);
  const first = parts[0]?.[0] || "";
  const second = parts[1]?.[0] || parts[0]?.[1] || "";
  return (first + second).toUpperCase();
}

function createAvatar(name: string, index: number, extraClass = ""): HTMLSpanElement {
  const span = document.createElement("span");
  const colorClass = AVATAR_CLASSES[index % AVATAR_CLASSES.length] || "";
  span.className = `avatar ${colorClass} ${extraClass}`.trim();
  span.textContent = getInitials(name);
  return span;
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
    <a href="/pages/doctors.html" class="active">Médecins</a>
    <a href="${dashboardUrl}" class="btn btn-secondary nav-btn">Mon espace</a>
  `;
}

function populateSpecialtyFilter(doctors: DoctorProfile[]): void {
  const select = document.getElementById("specialty-filter") as HTMLSelectElement | null;
  if (!select) return;

  const specialties = Array.from(new Set(doctors.map((d) => d.specialty))).sort((a, b) =>
    a.localeCompare(b, "fr")
  );

  select.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "Toutes les spécialités";
  select.appendChild(allOption);

  for (const specialty of specialties) {
    const opt = document.createElement("option");
    opt.value = specialty;
    opt.textContent = specialty;
    select.appendChild(opt);
  }
}

function renderDoctorDetails(doctor: DoctorProfile, index: number): void {
  const section = document.getElementById("doctor-detail");
  if (!section) return;

  section.style.display = "block";
  section.innerHTML = "";

  const header = document.createElement("div");
  header.className = "detail-header";

  const titleGroup = document.createElement("div");
  titleGroup.className = "detail-title-group";
  titleGroup.appendChild(createAvatar(doctor.fullName, index, "avatar-lg"));

  const titleWrap = document.createElement("div");
  const name = document.createElement("h2");
  name.textContent = doctor.fullName;
  const spec = document.createElement("p");
  spec.className = "doctor-specialty";
  spec.textContent = doctor.specialty;
  titleWrap.append(name, spec);
  titleGroup.appendChild(titleWrap);

  const actionsWrap = document.createElement("div");
  actionsWrap.style.display = "flex";
  actionsWrap.style.gap = "10px";

  const bookLink = document.createElement("a");
  bookLink.className = "btn btn-primary btn-small";
  bookLink.href = `/pages/booking.html?doctorId=${encodeURIComponent(doctor.id)}`;
  bookLink.textContent = "Réserver un créneau";

  const closeBtn = document.createElement("button");
  closeBtn.className = "btn btn-outline btn-small";
  closeBtn.type = "button";
  closeBtn.textContent = "Fermer";
  closeBtn.addEventListener("click", () => {
    section.style.display = "none";
  });

  actionsWrap.append(bookLink, closeBtn);
  header.append(titleGroup, actionsWrap);

  const desc = document.createElement("p");
  desc.className = "muted";
  desc.textContent = doctor.description;

  const grid = document.createElement("div");
  grid.className = "detail-grid";

  const items: [string, string][] = [
    ["Tarif de consultation", `${doctor.consultationPrice} DH`],
    ["Téléphone", doctor.phone],
    ["E-mail", doctor.email],
    ["Statut", doctor.isAvailable ? "Disponible" : "Indisponible"],
  ];

  for (const [label, value] of items) {
    const cell = document.createElement("div");
    cell.className = "detail-item";
    const small = document.createElement("small");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    cell.append(small, strong);
    grid.appendChild(cell);
  }

  section.append(header, desc, grid);
  section.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderDoctors(doctors: DoctorProfile[]): void {
  const grid = document.getElementById("doctors-grid");
  if (!grid) return;

  grid.innerHTML = "";

  if (doctors.length === 0) {
    const empty = document.createElement("div");
    empty.className = "card empty-state";
    empty.textContent = "Aucun médecin ne correspond à votre recherche.";
    grid.appendChild(empty);
    return;
  }

  doctors.forEach((doctor, index) => {
    const card = document.createElement("article");
    card.className = "card doctor-card";

    const top = document.createElement("div");
    top.className = "doctor-card-top";

    const heading = document.createElement("div");
    heading.className = "doctor-card-heading";
    const name = document.createElement("h2");
    name.textContent = doctor.fullName;
    const spec = document.createElement("p");
    spec.className = "doctor-specialty";
    spec.textContent = doctor.specialty;
    heading.append(name, spec);

    const badge = document.createElement("span");
    badge.className = `status-badge ${doctor.isAvailable ? "status-ok" : "status-error"}`;
    badge.textContent = doctor.isAvailable ? "Disponible" : "Indisponible";

    top.append(createAvatar(doctor.fullName, index, "avatar-lg"), heading, badge);

    const description = document.createElement("p");
    description.className = "doctor-description";
    description.textContent = doctor.description;

    const meta = document.createElement("div");
    meta.className = "doctor-meta";
    const priceLabel = document.createElement("span");
    priceLabel.className = "muted";
    priceLabel.textContent = "Consultation";
    const price = document.createElement("span");
    price.className = "doctor-price";
    price.textContent = `${doctor.consultationPrice} DH`;
    meta.append(priceLabel, price);

    const actions = document.createElement("div");
    actions.className = "doctor-actions";

    const slotsLink = document.createElement("a");
    slotsLink.className = "btn btn-primary btn-small";
    slotsLink.href = `/pages/booking.html?doctorId=${encodeURIComponent(doctor.id)}`;
    slotsLink.textContent = "Voir les créneaux";

    const profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.className = "btn btn-outline btn-small";
    profileBtn.textContent = "Détails";
    profileBtn.addEventListener("click", async () => {
      try {
        const res = await apiRequest<DoctorResponse>(`/api/doctors/${doctor.id}`);
        renderDoctorDetails(res.doctor, index);
      } catch {
        renderDoctorDetails(doctor, index);
      }
    });

    actions.append(slotsLink, profileBtn);
    card.append(top, description, meta, actions);
    grid.appendChild(card);
  });
}

function applyFilters(): void {
  const select = document.getElementById("specialty-filter") as HTMLSelectElement | null;
  const searchInput = document.getElementById("doctor-search") as HTMLInputElement | null;
  const statusEl = document.getElementById("doctors-status");

  const specialty = select?.value || "";
  const query = (searchInput?.value || "").trim().toLowerCase();

  const filtered = allDoctors.filter((d) => {
    const matchSpecialty = !specialty || d.specialty === specialty;
    const matchQuery =
      !query ||
      d.fullName.toLowerCase().includes(query) ||
      d.specialty.toLowerCase().includes(query) ||
      d.description.toLowerCase().includes(query);
    return matchSpecialty && matchQuery;
  });

  if (statusEl) {
    statusEl.textContent = `${filtered.length} médecin(s) affiché(s) sur ${allDoctors.length}.`;
  }
  renderDoctors(filtered);
}

async function loadDoctors(): Promise<void> {
  const statusEl = document.getElementById("doctors-status");
  const select = document.getElementById("specialty-filter");
  const searchInput = document.getElementById("doctor-search");

  try {
    const result = await apiRequest<DoctorsResponse>("/api/doctors");
    allDoctors = result.doctors;

    if (statusEl) {
      statusEl.textContent = `${allDoctors.length} spécialiste(s) disponible(s).`;
    }

    populateSpecialtyFilter(allDoctors);
    renderDoctors(allDoctors);

    if (select) {
      select.addEventListener("change", applyFilters);
    }
    if (searchInput) {
      searchInput.addEventListener("input", applyFilters);
    }
  } catch (error) {
    if (statusEl) {
      statusEl.textContent =
        error instanceof Error
          ? error.message
          : "Impossible de charger la liste des médecins.";
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateNavForSession();
  void loadDoctors();
});
