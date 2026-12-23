
const $ = id => document.getElementById(id);

let session = null;
let mappings = [];

const authArea = $("authArea");
const dashboard = $("dashboard");

const authPanels = [
  "loginPanel",
  "signupPanel",
  "forgotPanel",
  "recoveryPanel"
];

function showPanel(id) {
  authPanels.forEach(panel => {
    $(panel).hidden = panel !== id;
  });
  authArea.hidden = false;
}

function setMessage(id, message, kind = "") {
  const element = $(id);
  element.textContent = message;
  element.className = "form-message " + kind;
}

async function request(action, method = "POST", body = {}, token = "") {
  const response = await fetch(
    "/.netlify/functions/api?action=" + encodeURIComponent(action),
    {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {})
      },
      body: method === "GET" ? undefined : JSON.stringify(body)
    }
  );

  const raw = await response.text();
  let result;

  try {
    result = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(
      "Server response is invalid. Please check the Netlify deployment."
    );
  }

  if (!response.ok || !result.ok) {
    throw new Error(
      result.message || "Request failed. Please try again."
    );
  }

  return result;
}

async function api(action, method = "GET", body = null) {
  if (!session || !session.access_token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  return request(
    action,
    method,
    body || {},
    session.access_token
  );
}

// SHOW LOGIN / SIGNUP / FORGOT PASSWORD PANELS
document.querySelectorAll("[data-show]").forEach(button => {
  button.addEventListener("click", () => {
    showPanel(button.dataset.show);
  });
});

// LOGIN
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    setMessage("loginMsg", "Enter your email and password.", "error");
    return;
  }

  const button = $("loginForm").querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Signing in...";

  setMessage("loginMsg", "Checking your admin account...");

  try {
    const result = await request("login", "POST", {
      email,
      password
    });

    if (!result.session || !result.session.access_token) {
      throw new Error("Login response did not contain a valid session.");
    }

    session = result.session;

    authArea.hidden = true;
    dashboard.hidden = false;

    await load();

  } catch (error) {
    session = null;
    dashboard.hidden = true;
    authArea.hidden = false;

    setMessage("loginMsg", error.message, "error");

  } finally {
    button.disabled = false;
    button.textContent = "Sign In to Admin →";
  }
});

// CREATE ADMIN ACCOUNT
$("signupForm").addEventListener("submit", async event => {
  event.preventDefault();

  setMessage("signupMsg", "Creating account...");

  try {
    const result = await request("signup", "POST", {
      email: $("signupEmail").value.trim(),
      password: $("signupPassword").value,
      redirectTo: location.origin + "/admin/"
    });

    setMessage("signupMsg", result.message, "success");
    $("signupForm").reset();

  } catch (error) {
    setMessage("signupMsg", error.message, "error");
  }
});

// FORGOT PASSWORD
$("forgotForm").addEventListener("submit", async event => {
  event.preventDefault();

  setMessage("forgotMsg", "Sending recovery email...");

  try {
    const result = await request("forgot-password", "POST", {
      email: $("forgotEmail").value.trim(),
      redirectTo: location.origin + "/admin/?mode=recovery"
    });

    setMessage("forgotMsg", result.message, "success");

  } catch (error) {
    setMessage("forgotMsg", error.message, "error");
  }
});

// UPDATE PASSWORD AFTER RECOVERY
$("recoveryForm").addEventListener("submit", async event => {
  event.preventDefault();

  const password = $("newPassword").value;
  const confirm = $("confirmPassword").value;

  if (password.length < 8) {
    setMessage(
      "recoveryMsg",
      "Password must contain at least 8 characters.",
      "error"
    );
    return;
  }

  if (password !== confirm) {
    setMessage("recoveryMsg", "Passwords do not match.", "error");
    return;
  }

  try {
    await request(
      "update-password",
      "POST",
      { password },
      session?.access_token || ""
    );

    setMessage(
      "recoveryMsg",
      "Password updated successfully. You can now sign in.",
      "success"
    );

    session = null;
    $("recoveryForm").reset();

    setTimeout(() => {
      showPanel("loginPanel");
    }, 1500);

  } catch (error) {
    setMessage("recoveryMsg", error.message, "error");
  }
});

// LOGOUT
$("logoutBtn").addEventListener("click", () => {
  session = null;
  mappings = [];

  dashboard.hidden = true;
  showPanel("loginPanel");

  $("loginForm").reset();
  setMessage("loginMsg", "");
});

// LOAD MAPPINGS
async function load() {
  try {
    const result = await api("admin-mappings");
    mappings = result.mappings || [];
    render();

  } catch (error) {
    setMessage("formMsg", error.message, "error");

    if (/session|sign in|authorized|expired/i.test(error.message)) {
      session = null;
      dashboard.hidden = true;
      showPanel("loginPanel");
      setMessage("loginMsg", error.message, "error");
    }
  }
}

// DISPLAY MAPPINGS
function render() {
  const search = ($("mappingSearch").value || "")
    .trim()
    .toLowerCase();

  const filtered = mappings.filter(mapping => {
    return [
      mapping.bill_no,
      mapping.carrier,
      mapping.awb
    ].some(value =>
      String(value || "").toLowerCase().includes(search)
    );
  });

  $("totalCount").textContent = mappings.length;

  $("mappingRows").innerHTML = filtered.map(mapping => `
    <tr>
      <td><b>${escapeHTML(mapping.bill_no)}</b></td>
      <td>${escapeHTML(mapping.carrier)}</td>
      <td>${escapeHTML(mapping.awb)}</td>
      <td class="actions-cell">
        <button type="button" data-edit="${escapeHTML(mapping.id)}">Edit</button>
        <button type="button" data-delete="${escapeHTML(mapping.id)}">Delete</button>
      </td>
    </tr>
  `).join("") || `
    <tr>
      <td colspan="4">
        ${search ? "No matching mappings." : "No mappings saved yet."}
      </td>
    </tr>
  `;

  document.querySelectorAll("[data-edit]").forEach(button => {
    button.addEventListener("click", () => {
      editMapping(button.dataset.edit);
    });
  });

  document.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      deleteMapping(button.dataset.delete);
    });
  });
}

// EDIT MAPPING
function editMapping(id) {
  const mapping = mappings.find(item => item.id === id);
  if (!mapping) return;

  $("mappingId").value = mapping.id;
  $("bill").value = mapping.bill_no;
  $("carrier").value = mapping.carrier;
  $("awb").value = mapping.awb;

  $("formTitle").textContent = "Edit tracking mapping";

  setMessage("formMsg", "Editing " + mapping.bill_no);

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

// DELETE MAPPING
async function deleteMapping(id) {
  if (!confirm("Are you sure you want to delete this mapping?")) {
    return;
  }

  try {
    await api("admin-delete-mapping", "POST", { id });
    await load();

  } catch (error) {
    alert(error.message);
  }
}

// SAVE NEW OR EDITED MAPPING
$("mappingForm").addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("mappingForm").querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Saving...";

  const body = {
    id: $("mappingId").value || undefined,
    bill_no: $("bill").value.trim(),
    carrier: $("carrier").value,
    awb: $("awb").value.trim()
  };

  try {
    await api("admin-save-mapping", "POST", body);

    setMessage(
      "formMsg",
      "Mapping saved successfully.",
      "success"
    );

    $("mappingForm").reset();
    $("mappingId").value = "";
    $("formTitle").textContent = "＋ Add tracking mapping";

    await load();

  } catch (error) {
    setMessage("formMsg", error.message, "error");

  } finally {
    button.disabled = false;
    button.textContent = "Save Mapping";
  }
});

// CLEAR FORM
$("clearBtn").addEventListener("click", () => {
  $("mappingForm").reset();
  $("mappingId").value = "";
  $("formTitle").textContent = "＋ Add tracking mapping";
  setMessage("formMsg", "");
});

// REFRESH AND SEARCH
$("refreshBtn").addEventListener("click", load);
$("mappingSearch").addEventListener("input", render);

// SAFE HTML TEXT
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// PASSWORD RECOVERY SESSION
function readRecoverySession() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const token = hash.get("access_token");
  const type = hash.get("type");

  if (token && type === "recovery") {
    session = { access_token: token };

    history.replaceState(
      null,
      "",
      location.pathname + "?mode=recovery"
    );

    showPanel("recoveryPanel");
    setMessage(
      "recoveryMsg",
      "Recovery link verified. Enter your new password."
    );

    return true;
  }

  return false;
}

// INITIAL PAGE
if (!readRecoverySession()) {
  const mode = new URLSearchParams(location.search).get("mode");

  showPanel(
    mode === "recovery" ? "recoveryPanel" : "loginPanel"
  );

  if (mode === "recovery") {
    setMessage(
      "recoveryMsg",
      "Recovery link detected. Enter your new password."
    );
  }
}
