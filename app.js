const signedOut = document.querySelector("#signed-out");
const signedIn = document.querySelector("#signed-in");
const statusMessage = document.querySelector("#status");
const piLoginButton = document.querySelector("#pi-login");
const authOptions = document.querySelector("#auth-options");
const demoOptions = document.querySelector("#demo-options");
const demoPreviewButton = document.querySelector("#demo-preview");
const emailForm = document.querySelector("#email-form");
const modeToggle = document.querySelector("#mode-toggle");
const nameField = document.querySelector("#name-field");
const nameInput = document.querySelector("#full-name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const emailSubmit = document.querySelector("#email-submit");
const tokenStorageKey = "gtn-session-token";

let isRegisterMode = false;
let piReady = false;
let isDemoMode = false;

function showStatus(message, isSuccess = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("success", isSuccess);
}

function setBusy(isBusy) {
  piLoginButton.disabled = isBusy;
  emailSubmit.disabled = isBusy;
  modeToggle.disabled = isBusy;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  const token = sessionStorage.getItem(tokenStorageKey);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(path, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.message || "The request could not be completed.");
  }
  return body;
}

function renderSignedIn(user) {
  const name = user.fullName || user.full_name || user.piUsername || user.pi_username || "GTN member";
  const email = user.email || "";
  const piName = user.piUsername || user.pi_username || "";
  document.querySelector("#account-state").textContent = "SIGNED IN";
  document.querySelector("#profile-name").textContent = name;
  document.querySelector("#profile-details").textContent =
    [piName ? `Pi: @${piName}` : "", email].filter(Boolean).join(" · ") ||
    "Connected with Golden Trust Network";
  signedOut.classList.add("hidden");
  signedIn.classList.remove("hidden");
}

function saveSession(result) {
  sessionStorage.setItem(tokenStorageKey, result.token);
  renderSignedIn(result.user);
  showStatus("");
}

function enableDemoMode() {
  isDemoMode = true;
  sessionStorage.removeItem(tokenStorageKey);
  authOptions.classList.add("hidden");
  demoOptions.classList.remove("hidden");
  document.querySelector("#intro-details").textContent =
    "Explore a sample GTN member experience. No real account or Pi authentication is used.";
  document.querySelector("#footer-note").textContent =
    "Contest demo only. Pi sign-in is unavailable while awaiting Pi Network authorization.";
}

demoPreviewButton.addEventListener("click", () => {
  document.querySelector("#account-state").textContent = "DEMO PREVIEW — NOT AUTHENTICATED";
  document.querySelector("#profile-name").textContent = "Sample GTN member";
  document.querySelector("#profile-details").textContent =
    "Sample data only · No Pi account is connected";
  signedOut.classList.add("hidden");
  signedIn.classList.remove("hidden");
});

modeToggle.addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  nameField.classList.toggle("hidden", !isRegisterMode);
  nameInput.required = isRegisterMode;
  passwordInput.autocomplete = isRegisterMode ? "new-password" : "current-password";
  emailSubmit.textContent = isRegisterMode ? "Create email account" : "Sign in with email";
  modeToggle.textContent = isRegisterMode
    ? "Already registered? Sign in"
    : "New to GTN? Create an email account";
  showStatus("");
});

emailForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(true);
  showStatus("");

  const payload = {
    fullName: nameInput.value,
    email: emailInput.value,
    password: passwordInput.value
  };

  try {
    if (isRegisterMode) {
      const result = await request("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      passwordInput.value = "";
      showStatus(result.message, true);
      isRegisterMode = false;
      nameField.classList.add("hidden");
      nameInput.required = false;
      emailSubmit.textContent = "Sign in with email";
      modeToggle.textContent = "New to GTN? Create an email account";
    } else {
      const result = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: payload.email, password: payload.password })
      });
      saveSession(result);
    }
  } catch (error) {
    showStatus(error.message);
  } finally {
    setBusy(false);
  }
});

piLoginButton.addEventListener("click", async () => {
  if (!piReady || !window.Pi) {
    showStatus("Open this app in Pi Browser to sign in with Pi.");
    return;
  }

  setBusy(true);
  showStatus("");
  try {
    const auth = await window.Pi.authenticate(["username"], () => {});
    const result = await request("/api/auth/pi", {
      method: "POST",
      body: JSON.stringify({ accessToken: auth.accessToken })
    });
    saveSession(result);
  } catch (error) {
    showStatus(error.message || "Pi sign-in could not be completed.");
  } finally {
    setBusy(false);
  }
});

document.querySelector("#sign-out").addEventListener("click", () => {
  sessionStorage.removeItem(tokenStorageKey);
  signedIn.classList.add("hidden");
  signedOut.classList.remove("hidden");
  if (isDemoMode) {
    showStatus("");
    return;
  }
  emailForm.reset();
  showStatus("You have signed out.", true);
});

async function initialize() {
  try {
    const previewResponse = await fetch("./static-preview.json");
    if (previewResponse.ok && (await previewResponse.json()).demoMode === true) {
      enableDemoMode();
      return;
    }
  } catch {
    // The marker is only present in the GitHub Pages build.
  }

  try {
    const config = await request("/api/public-config");
    isDemoMode = config.demoMode === true;
    if (isDemoMode) {
      enableDemoMode();
      return;
    }

    if (window.Pi) {
      window.Pi.init({ version: "2.0", sandbox: config.piSandbox });
      piReady = true;
    }
  } catch {
    showStatus("Unable to load sign-in settings. Please refresh the page.");
  }

  const token = sessionStorage.getItem(tokenStorageKey);
  if (!token) return;

  try {
    const result = await request("/api/auth/me");
    renderSignedIn(result.user);
  } catch {
    sessionStorage.removeItem(tokenStorageKey);
  }
}

initialize();
