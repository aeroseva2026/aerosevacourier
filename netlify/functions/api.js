
const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

const reply = (statusCode, data) => ({
  statusCode,
  headers: HEADERS,
  body: JSON.stringify(data)
});

const clean = (value, max = 300) =>
  String(value ?? "").trim().slice(0, max);

function config() {
  return {
    url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    anonKey: process.env.SUPABASE_ANON_KEY || ""
  };
}

function approvedEmail(email) {
  const allowed = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map(x => x.trim().toLowerCase())
    .filter(Boolean);

  return allowed.includes(String(email || "").trim().toLowerCase());
}

async function database(path, method = "GET", body, prefer) {
  const { url, serviceKey } = config();

  if (!url || !serviceKey) {
    throw new Error(
      "Netlify configuration missing: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json"
  };

  if (prefer) headers.Prefer = prefer;

  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const raw = await response.text();
  let data = null;

  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    throw new Error("Supabase returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.details ||
      data?.hint ||
      `Database request failed (${response.status}).`
    );
  }

  return data;
}

async function authRequest(path, method, payload) {
  const { url, anonKey } = config();

  if (!url || !anonKey) {
    throw new Error(
      "Supabase Auth configuration missing. Check SUPABASE_URL and SUPABASE_ANON_KEY in Netlify."
    );
  }

  const response = await fetch(`${url}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.msg ||
      data.message ||
      data.error_description ||
      data.error ||
      "Authentication failed. Check email and password."
    );
  }

  return data;
}

function bearerToken(event) {
  const headers = event.headers || {};
  const value = headers.authorization || headers.Authorization || "";
  return value.replace(/^Bearer\s+/i, "").trim();
}

async function verifyAdmin(event) {
  const token = bearerToken(event);

  if (!token) {
    throw new Error("Admin session missing. Please sign in again.");
  }

  const { url, anonKey } = config();

  if (!url || !anonKey) {
    throw new Error("Supabase Auth configuration is incomplete.");
  }

  const response = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`
    }
  });

  const user = await response.json().catch(() => ({}));

  if (!response.ok || !user.email) {
    throw new Error("Your login session has expired. Please sign in again.");
  }

  if (!approvedEmail(user.email)) {
    throw new Error("This email is not approved for Aero Seva admin access.");
  }

  return user;
}

exports.handler = async event => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        ...HEADERS,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS"
      },
      body: ""
    };
  }

  try {
    const query = event.queryStringParameters || {};
    const action = query.action || "";
    let body = {};

    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch {
        return reply(400, {
          ok: false,
          message: "Invalid request data."
        });
      }
    }

    // ADMIN LOGIN
    if (action === "login" && event.httpMethod === "POST") {
      const email = clean(body.email, 200).toLowerCase();
      const password = String(body.password || "");

      if (!email || !password) {
        return reply(400, {
          ok: false,
          message: "Enter your admin email and password."
        });
      }

      if (!approvedEmail(email)) {
        return reply(403, {
          ok: false,
          message: "This email is not approved in Netlify ADMIN_EMAILS."
        });
      }

      const result = await authRequest(
        "token?grant_type=password",
        "POST",
        { email, password }
      );

      return reply(200, {
        ok: true,
        session: {
          access_token: result.access_token,
          refresh_token: result.refresh_token,
          expires_at: result.expires_at
        }
      });
    }

    // ADMIN SIGN UP
    if (action === "signup" && event.httpMethod === "POST") {
      const email = clean(body.email, 200).toLowerCase();
      const password = String(body.password || "");

      if (!approvedEmail(email)) {
        return reply(403, {
          ok: false,
          message: "This email is not approved for Aero Seva admin access."
        });
      }

      if (password.length < 8) {
        return reply(400, {
          ok: false,
          message: "Password must contain at least 8 characters."
        });
      }

      const redirect = clean(body.redirectTo, 500);
      const path = "signup" +
        (redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : "");

      await authRequest(path, "POST", { email, password });

      return reply(200, {
        ok: true,
        message: "Account request submitted. Check your email if confirmation is enabled."
      });
    }

    // FORGOT PASSWORD
    if (action === "forgot-password" && event.httpMethod === "POST") {
      const email = clean(body.email, 200).toLowerCase();

      if (!approvedEmail(email)) {
        return reply(200, {
          ok: true,
          message: "If this approved email has an account, a recovery email will be sent."
        });
      }

      const redirect = clean(body.redirectTo, 500);
      const path = "recover" +
        (redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : "");

      await authRequest(path, "POST", { email });

      return reply(200, {
        ok: true,
        message: "If this email has an account, a secure recovery link has been sent."
      });
    }

    // UPDATE PASSWORD
    if (action === "update-password" && event.httpMethod === "POST") {
      const password = String(body.password || "");

      if (password.length < 8) {
        return reply(400, {
          ok: false,
          message: "Password must contain at least 8 characters."
        });
      }

      await verifyAdmin(event);

      const { url, anonKey } = config();
      const token = bearerToken(event);

      const response = await fetch(`${url}/auth/v1/user`, {
        method: "PUT",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ password })
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          result.msg ||
          "Could not update the password."
        );
      }

      return reply(200, { ok: true });
    }

    // CUSTOMER TRACKING LOOKUP
    // Uses the existing public.shipments table.
    if (action === "track" && event.httpMethod === "GET") {
      const bill = clean(query.bill, 60);

      if (!bill) {
        return reply(400, {
          ok: false,
          message: "Enter your Aero Seva bill number."
        });
      }

      const filter = encodeURIComponent(bill);

      const rows = await database(
        `shipments?bill_no=eq.${filter}&select=bill_no,carrier,awb,status,location,updated_at&limit=1`
      );

      if (!rows || !rows.length) {
        return reply(404, {
          ok: false,
          message: "No tracking mapping found for this Aero Seva bill number. Please check the number or contact Aero Seva."
        });
      }

      const shipment = rows[0];

      return reply(200, {
        ok: true,
        mapping: {
          bill_no: shipment.bill_no,
          carrier: shipment.carrier,
          awb: shipment.awb,
          status: shipment.status,
          location: shipment.location,
          updated_at: shipment.updated_at
        },
        live_tracking: false,
        message: "Courier partner and tracking number found."
      });
    }

    // ALL ADMIN ACTIONS REQUIRE A VERIFIED ADMIN SESSION
    if (action.startsWith("admin-")) {
      await verifyAdmin(event);

      // LIST MAPPINGS
      if (action === "admin-mappings" && event.httpMethod === "GET") {
        const mappings = await database(
          "shipments?select=id,bill_no,carrier,awb,created_at,updated_at&order=created_at.desc&limit=1000"
        );

        return reply(200, {
          ok: true,
          mappings: mappings || []
        });
      }

      // SAVE OR EDIT MAPPING
      if (action === "admin-save-mapping" && event.httpMethod === "POST") {
        const record = {
          bill_no: clean(body.bill_no, 60),
          carrier: clean(body.carrier, 40),
          awb: clean(body.awb, 120),
          updated_at: new Date().toISOString()
        };

        if (!record.bill_no || !record.carrier || !record.awb) {
          return reply(400, {
            ok: false,
            message: "Bill number, courier partner and AWB number are required."
          });
        }

        let rows;

        if (body.id) {
          rows = await database(
            `shipments?id=eq.${encodeURIComponent(clean(body.id, 80))}`,
            "PATCH",
            record,
            "return=representation"
          );

          if (!rows || !rows.length) {
            return reply(404, {
              ok: false,
              message: "Mapping not found. Refresh the page and try again."
            });
          }
        } else {
          rows = await database(
            "shipments?on_conflict=bill_no",
            "POST",
            record,
            "resolution=merge-duplicates,return=representation"
          );
        }

        return reply(200, {
          ok: true,
          mapping: rows?.[0] || record
        });
      }

      // DELETE MAPPING
      if (action === "admin-delete-mapping" && event.httpMethod === "POST") {
        const id = clean(body.id, 80);

        if (!id) {
          return reply(400, {
            ok: false,
            message: "Mapping ID is missing."
          });
        }

        await database(
          `shipments?id=eq.${encodeURIComponent(id)}`,
          "DELETE",
          undefined,
          "return=minimal"
        );

        return reply(200, { ok: true });
      }
    }

    return reply(404, {
      ok: false,
      message: "Requested Aero Seva service was not found."
    });

  } catch (error) {
    return reply(500, {
      ok: false,
      message: error.message || "Unexpected server error."
    });
  }
};
