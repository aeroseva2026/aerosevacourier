
/* Aero Seva Courier - Netlify API
   Mapping-only admin system.
   Uses existing public.shipment_mappings table.
   Service role key stays on Netlify only.
*/

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const reply = (statusCode, body) => ({
  statusCode,
  headers,
  body: JSON.stringify(body)
});

function config() {
  return {
    url: String(process.env.SUPABASE_URL || '').replace(/\/$/, ''),
    anon: process.env.SUPABASE_ANON_KEY || '',
    service: process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  };
}

function getToken(event) {
  const h = event.headers || {};
  return String(h.authorization || h.Authorization || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

function isAdmin(email) {
  const allowed = String(
    process.env.ADMIN_EMAILS || 'aeroseva2026@gmail.com'
  )
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(Boolean);

  return allowed.includes(
    String(email || '').trim().toLowerCase()
  );
}

async function supabase(path, key, options = {}) {
  const { url } = config();

  if (!url) {
    throw new Error('SUPABASE_URL is missing in Netlify.');
  }

  if (!key) {
    throw new Error('Supabase API key is missing in Netlify.');
  }

  const requestHeaders = {
    apikey: key,
    Authorization: `Bearer ${options.token || key}`,
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const response = await fetch(`${url}${path}`, {
    method: options.method || 'GET',
    headers: requestHeaders,
    body: options.body,
    cache: 'no-store'
  });

  const raw = await response.text();
  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (_) {
    data = { message: raw };
  }

  if (!response.ok) {
    throw new Error(
      data.msg ||
      data.message ||
      data.error_description ||
      data.error ||
      `Supabase returned HTTP ${response.status}.`
    );
  }

  return data;
}

async function verifyAdmin(token) {
  if (!token) {
    throw new Error('Admin session missing. Please sign in again.');
  }

  const { anon } = config();

  const user = await supabase(
    '/auth/v1/user',
    anon,
    { token }
  );

  if (!user.email || !isAdmin(user.email)) {
    throw new Error(
      'This account is not authorized as an Aero Seva Courier admin.'
    );
  }

  return user;
}

function getOrigin(event) {
  const envUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;

  if (envUrl) {
    return String(envUrl).replace(/\/$/, '');
  }

  const h = event.headers || {};
  const host = h['x-forwarded-host'] || h.host || h.Host;
  const proto = h['x-forwarded-proto'] || 'https';

  return host ? `${proto}://${host}` : '';
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers,
      body: ''
    };
  }

  try {
    const { url, anon, service } = config();

    if (!url || !anon || !service) {
      return reply(500, {
        error:
          'Backend configuration missing. Check SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in this Aero Seva Courier Netlify site.'
      });
    }

    const action =
      (event.queryStringParameters &&
        event.queryStringParameters.action) || '';

    let body = {};

    try {
      body = event.body ? JSON.parse(event.body) : {};
    } catch (_) {
      return reply(400, {
        error: 'Invalid request body. Please try again.'
      });
    }

    // CUSTOMER BILL NUMBER LOOKUP
    if (action === 'track' && event.httpMethod === 'GET') {
      const bill = String(
        (event.queryStringParameters &&
          event.queryStringParameters.bill) || ''
      ).trim();

      if (!bill) {
        return reply(400, {
          error: 'Enter your Aero Seva Courier bill number.'
        });
      }

      const rows = await supabase(
        `/rest/v1/shipment_mappings?select=bill_no,carrier,awb&bill_no=eq.${encodeURIComponent(bill)}&limit=1`,
        service
      );

      return reply(200, {
        mapping: rows[0] || null
      });
    }

    // ADMIN LOGIN
    if (action === 'login' && event.httpMethod === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) {
        return reply(400, {
          error: 'Enter your admin email and password.'
        });
      }

      const session = await supabase(
        '/auth/v1/token?grant_type=password',
        anon,
        {
          method: 'POST',
          body: JSON.stringify({ email, password })
        }
      );

      if (!isAdmin(session.user && session.user.email)) {
        return reply(403, {
          error:
            'This account is not authorized as an Aero Seva Courier admin. Check ADMIN_EMAILS in this Netlify site.'
        });
      }

      return reply(200, {
        access_token: session.access_token,
        token_type: session.token_type || 'bearer',
        expires_in: session.expires_in
      });
    }

    // FORGOT PASSWORD
    if (
      (action === 'recovery' || action === 'forgot-password') &&
      event.httpMethod === 'POST'
    ) {
      const email = String(body.email || '').trim().toLowerCase();

      if (!email) {
        return reply(400, {
          error: 'Enter your admin email address.'
        });
      }

      if (!isAdmin(email)) {
        return reply(200, {
          message:
            'If this email is registered and approved, a recovery email will be sent.'
        });
      }

      const origin = getOrigin(event);
      const redirect = `${origin}/admin/`;

      await supabase(
        `/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`,
        anon,
        {
          method: 'POST',
          body: JSON.stringify({ email })
        }
      );

      return reply(200, {
        message: 'Password recovery email requested. Check your inbox.'
      });
    }

    // UPDATE PASSWORD
    if (
      action === 'update-password' &&
      event.httpMethod === 'POST'
    ) {
      const token = getToken(event);
      await verifyAdmin(token);

      const password = String(body.password || '');

      if (password.length < 8) {
        return reply(400, {
          error: 'New password must be at least 8 characters.'
        });
      }

      await supabase(
        '/auth/v1/user',
        anon,
        {
          method: 'PUT',
          token,
          body: JSON.stringify({ password })
        }
      );

      return reply(200, {
        message: 'Password updated successfully.'
      });
    }

    // OTHER ADMIN ACTIONS REQUIRE A VALID ADMIN SESSION
    const token = getToken(event);
    await verifyAdmin(token);

    // LIST MAPPINGS
    if (
      (action === 'list' || action === 'admin-mappings') &&
      event.httpMethod === 'GET'
    ) {
      const rows = await supabase(
        '/rest/v1/shipment_mappings?select=id,bill_no,carrier,awb,updated_at&order=updated_at.desc',
        service
      );

      return reply(200, {
        mappings: rows
      });
    }

    // SAVE OR UPDATE MAPPING
    if (
      (action === 'save' || action === 'admin-save-mapping') &&
      event.httpMethod === 'POST'
    ) {
      const bill = String(body.bill_no || '').trim();
      const carrier = String(body.carrier || '').trim();
      const awb = String(body.awb || '').trim();

      if (!bill || !carrier || !awb) {
        return reply(400, {
          error:
            'Bill number, service provider and AWB are all required.'
        });
      }

      const row = {
        bill_no: bill,
        carrier,
        awb,
        updated_at: new Date().toISOString()
      };

      let path = '/rest/v1/shipment_mappings';
      let method = 'POST';
      let prefer = 'resolution=merge-duplicates,return=representation';

      if (body.id) {
        path += `?id=eq.${encodeURIComponent(String(body.id))}`;
        method = 'PATCH';
        prefer = 'return=representation';
      } else {
        path += '?on_conflict=bill_no';
      }

      const saved = await supabase(
        path,
        service,
        {
          method,
          body: JSON.stringify(row),
          headers: { Prefer: prefer }
        }
      );

      return reply(200, {
        mapping: Array.isArray(saved) ? (saved[0] || null) : null
      });
    }

    // DELETE MAPPING
    if (
      (action === 'delete' || action === 'admin-delete-mapping') &&
      event.httpMethod === 'POST'
    ) {
      if (!body.id) {
        return reply(400, {
          error: 'Mapping ID is required.'
        });
      }

      await supabase(
        `/rest/v1/shipment_mappings?id=eq.${encodeURIComponent(String(body.id))}`,
        service,
        { method: 'DELETE' }
      );

      return reply(200, {
        deleted: true
      });
    }

    return reply(404, {
      error: 'Unknown API action.'
    });

  } catch (err) {
    const msg = err && err.message
      ? err.message
      : 'Unexpected server error.';

    const status =
      /session missing|unauthorized|not authorized|admin access denied/i.test(msg)
        ? 401
        : 400;

    return reply(status, {
      error: msg
    });
  }
};
