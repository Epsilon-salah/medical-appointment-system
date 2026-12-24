import { apiRequest, clearSession, getToken } from "./api.js";
import type { PublicUser } from "./api.js";

interface HealthResponse {
  success: boolean;
  message: string;
  database: {
    name: string;
    connected: boolean;
  };
  timestamp: string;
}

interface MeResponse {
  success: boolean;
  user: PublicUser;
}

const ROLE_LABELS: Record<PublicUser["role"], string> = {
  patient: "Patient",
  doctor: "Médecin",
  admin: "Administrateur",
};

/**
 * Checks if a user is logged in by calling the protected GET /api/auth/me route.
 * If the token is invalid or expired, clears localStorage.
 */
async function checkUserSession(): Promise<void> {
  const token = getToken();
  if (!token) {
    return;
  }

  const sessionCard = document.getElementById("session-card");
  const welcomeTitle = document.getElementById("welcome-title");
  const welcomeDetails = document.getElementById("welcome-details");
  const logoutBtn = document.getElementById("logout-btn");
  const navLinks = document.getElementById("nav-links");

  try {
    const result = await apiRequest<MeResponse>("/api/auth/me");
    const user = result.user;

    if (sessionCard && welcomeTitle && welcomeDetails) {
      welcomeTitle.textContent = `Bonjour, ${user.fullName}`;
      welcomeDetails.textContent = `Connecté en tant que ${ROLE_LABELS[user.role]} • ${user.email}`;
      sessionCard.style.display = "block";
    }

    const dashboardUrl =
      user.role === "admin"
        ? "/pages/admin-dashboard.html"
        : user.role === "doctor"
        ? "/pages/doctor-dashboard.html"
        : "/pages/patient-dashboard.html";

    if (navLinks) {
      navLinks.innerHTML = `
        <a href="/" class="active">Accueil</a>
        <a href="/pages/doctors.html">Médecins</a>
        <a href="${dashboardUrl}" class="btn btn-secondary nav-btn">Mon espace</a>
      `;
    }

    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        clearSession();
        window.location.reload();
      });
    }
  } catch {
    clearSession();
  }
}

/**
 * Checks the backend server and MongoDB status on page load.
 */
async function checkServerStatus(): Promise<void> {
  const statusEl = document.getElementById("system-status");
  const detailsEl = document.getElementById("system-details");
  const refreshBtn = document.getElementById("refresh-status-btn");

  if (!statusEl || !detailsEl) {
    return;
  }

  statusEl.textContent = "Vérification en cours...";
  statusEl.className = "status-badge status-loading";

  try {
    const result = await apiRequest<HealthResponse>("/api/health");

    if (result.database.connected) {
      statusEl.textContent = "Système opérationnel";
      statusEl.className = "status-badge status-ok";
      detailsEl.textContent = `Serveur actif • Base de données « ${result.database.name} » connectée.`;
    } else {
      statusEl.textContent = "Base de données hors ligne";
      statusEl.className = "status-badge status-error";
      detailsEl.textContent = `Serveur actif, mais MongoDB (${result.database.name}) ne répond pas.`;
    }
  } catch (error) {
    statusEl.textContent = "Serveur inaccessible";
    statusEl.className = "status-badge status-error";
    detailsEl.textContent =
      error instanceof Error ? error.message : "Impossible de contacter l'API.";
  }

  if (refreshBtn && !refreshBtn.dataset.bound) {
    refreshBtn.dataset.bound = "true";
    refreshBtn.addEventListener("click", () => {
      void checkServerStatus();
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  void checkUserSession();
  void checkServerStatus();
});
