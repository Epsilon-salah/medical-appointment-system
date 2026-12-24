import { apiRequest, saveSession } from "./api.js";
import type { PublicUser } from "./api.js";

interface AuthResponse {
  success: boolean;
  message: string;
  token: string;
  user: PublicUser;
}

function showMessage(element: HTMLElement | null, message: string, type: "error" | "success"): void {
  if (!element) {
    return;
  }
  element.textContent = message;
  element.className = `alert alert-${type} visible`;
}

function clearMessage(element: HTMLElement | null): void {
  if (!element) {
    return;
  }
  element.textContent = "";
  element.className = "alert";
}

function getDashboardPath(role: PublicUser["role"]): string {
  if (role === "admin") return "/pages/admin-dashboard.html";
  if (role === "doctor") return "/pages/doctor-dashboard.html";
  return "/pages/patient-dashboard.html";
}

/**
 * Handles the login form on /pages/login.html.
 */
function setupLoginForm(): void {
  const form = document.getElementById("login-form") as HTMLFormElement | null;
  if (!form) {
    return;
  }

  const emailInput = document.getElementById("email") as HTMLInputElement;
  const passwordInput = document.getElementById("password") as HTMLInputElement;
  const messageEl = document.getElementById("auth-message");
  const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage(messageEl);

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage(messageEl, "Veuillez remplir tous les champs.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Connexion en cours...";

    try {
      const result = await apiRequest<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      saveSession(result.token, result.user);
      showMessage(messageEl, "Connexion réussie ! Redirection...", "success");

      setTimeout(() => {
        window.location.href = getDashboardPath(result.user.role);
      }, 500);
    } catch (error) {
      showMessage(
        messageEl,
        error instanceof Error ? error.message : "Erreur lors de la connexion.",
        "error"
      );
      submitBtn.disabled = false;
      submitBtn.textContent = "Se connecter";
    }
  });
}

/**
 * Handles the patient registration form on /pages/register.html.
 */
function setupRegisterForm(): void {
  const form = document.getElementById("register-form") as HTMLFormElement | null;
  if (!form) {
    return;
  }

  const fullNameInput = document.getElementById("fullName") as HTMLInputElement;
  const emailInput = document.getElementById("email") as HTMLInputElement;
  const phoneInput = document.getElementById("phone") as HTMLInputElement;
  const passwordInput = document.getElementById("password") as HTMLInputElement;
  const confirmInput = document.getElementById("confirmPassword") as HTMLInputElement;
  const messageEl = document.getElementById("auth-message");
  const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage(messageEl);

    const fullName = fullNameInput.value.trim();
    const email = emailInput.value.trim();
    const phone = phoneInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;

    if (!fullName || !email || !phone || !password || !confirmPassword) {
      showMessage(messageEl, "Veuillez remplir tous les champs.", "error");
      return;
    }

    if (password.length < 6) {
      showMessage(
        messageEl,
        "Le mot de passe doit contenir au moins 6 caractères.",
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      showMessage(messageEl, "Les mots de passe ne correspondent pas.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Création du compte...";

    try {
      const result = await apiRequest<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ fullName, email, phone, password }),
      });

      saveSession(result.token, result.user);
      showMessage(messageEl, "Compte créé avec succès ! Redirection...", "success");

      setTimeout(() => {
        window.location.href = getDashboardPath(result.user.role);
      }, 500);
    } catch (error) {
      showMessage(
        messageEl,
        error instanceof Error ? error.message : "Erreur lors de l'inscription.",
        "error"
      );
      submitBtn.disabled = false;
      submitBtn.textContent = "Créer mon compte";
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupLoginForm();
  setupRegisterForm();
});
