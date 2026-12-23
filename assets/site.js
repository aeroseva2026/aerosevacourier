
const year = document.getElementById("year");
if (year) {
  year.textContent = new Date().getFullYear();
}

const menuButton = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");

if (menuButton && navLinks) {
  menuButton.addEventListener("click", () => {
    navLinks.classList.toggle("open");
  });
}

const form = document.getElementById("trackForm");
const output = document.getElementById("trackResult");

if (form && output) {
  form.addEventListener("submit", async event => {
    event.preventDefault();

    const bill = document.getElementById("billNo").value.trim();

    if (!bill) {
      output.textContent = "Please enter your Aero Seva bill number.";
      return;
    }

    output.innerHTML =
      '<div class="hint">Searching your Aero Seva bill number...</div>';

    try {
      const response = await fetch(
        "/.netlify/functions/api?action=track&bill=" +
        encodeURIComponent(bill),
        { method: "GET", cache: "no-store" }
      );

      const raw = await response.text();
      let result;

      try {
        result = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(
          "Tracking service returned an invalid response. Please try again later."
        );
      }

      if (!response.ok || !result.ok) {
        throw new Error(
          result.message || "No mapping found. Please contact Aero Seva."
        );
      }

      const mapping = result.mapping || {};

      output.innerHTML = `
        <div class="result-card">
          <div class="result-top">
            <div>
              <small class="hint">AERO SEVA BILL NUMBER</small>
              <h3>${escapeHTML(mapping.bill_no)}</h3>
              <p class="hint">
                Courier Partner:
                <b>${escapeHTML(mapping.carrier)}</b>
              </p>
            </div>
            <span class="pill">Mapping Found</span>
          </div>

          <div class="tracking-awb">
            <small class="hint">COURIER TRACKING NUMBER / AWB</small>
            <h3>${escapeHTML(mapping.awb)}</h3>
          </div>

          <div class="timeline">
            <div class="event">
              <b>Courier tracking is linked</b>
              <p>
                Your Aero Seva bill number is successfully linked
                to the courier tracking number.
              </p>
              <small>
                Live courier scan updates will appear after the
                official carrier API connection is activated.
              </small>
            </div>
          </div>

          <p class="tracking-notice">
            Your shipment mapping is available. For assistance,
            call +91 9998242335 or +91 9998242336.
          </p>
        </div>
      `;

    } catch (error) {
      output.innerHTML = `
        <div class="result-card">
          <b>Tracking information unavailable</b>
          <p class="hint">
            ${escapeHTML(error.message)}
            For assistance call +91 9998242335 / +91 9998242336.
          </p>
        </div>
      `;
    }
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
