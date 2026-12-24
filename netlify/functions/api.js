
const H = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const reply = (statusCode, data) => ({
  statusCode,
  headers: H,
  body: JSON.stringify(data)
});

const cfg = () => ({
  url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
  anon: process.env.SUPABASE_ANON_KEY || '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || ''
});

async function sb(path, key, opt = {}) {
  const c = cfg();
  if (!c.url || !key) throw Error('Supabase configuration missing.');

  const r = await fetch(c.url + path, {
    method: opt.method || 'GET',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + (opt.token || key),
      'Content-Type': 'application/json',
      ...(opt.headers || {})
    },
    body: opt.body,
    cache: 'no-store'
  });

  const t = await r.text();
  let d = {};
  try { d = t ? JSON.parse(t) : {}; }
  catch { d = { message: t }; }

  if (!r.ok) {
    throw Error(d.message || d.msg || d.error_description || 'Supabase HTTP ' + r.status);
  }
  return d;
}

const token = e =>
  String(e.headers.authorization || e.headers.Authorization || '')
    .replace(/^Bearer\s+/i, '').trim();

const allowed = email =>
  (process.env.ADMIN_EMAILS || 'aeroseva2026@gmail.com')
    .toLowerCase().split(',').map(x => x.trim())
    .includes(String(email || '').toLowerCase());

async function admin(e) {
  const t = token(e);
  if (!t) throw Error('Admin session missing.');

  const u = await sb('/auth/v1/user', cfg().anon, { token: t });
  if (!allowed(u.email)) throw Error('Admin access denied.');
  return t;
}

function safeTrackingUrl(template, awb) {
  if (!template) return '';
  const encoded = encodeURIComponent(awb);
  const u = template.includes('{awb}')
    ? template.replaceAll('{awb}', encoded)
    : template;

  try {
    const x = new URL(u);
    if (x.protocol !== 'https:') throw Error();
    return x.toString();
  } catch {
    throw Error('Invalid Tracking URL. HTTPS required.');
  }
}

/* ASTHA API SUPPORT */
async function asthaTrack(awb) {
  const username = process.env.ASTHA_API_USERNAME;
  const password = process.env.ASTHA_API_PASSWORD;
  const apiKey = process.env.ASTHA_API_KEY;

  if (!username || !password || !apiKey) {
    throw Error('Astha API credentials are missing in Netlify.');
  }

  const auth = 'Basic ' + Buffer.from(username + ':' + password).toString('base64');
  const endpoint = 'https://asthacourier.com/api/track';

  let response;

  // First attempt: GET, as mentioned in Astha documentation.
  const url = new URL(endpoint);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('awb_no', awb);

  response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: auth,
      Accept: 'application/json'
    }
  });

  // Fallback: documentation also describes a raw JSON request body.
  if (!response.ok) {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: auth,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        api_key: apiKey,
        awb_no: awb
      })
    });
  }

  const raw = await response.text();
  let data;

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw Error('Astha returned a non-JSON response. HTTP ' + response.status);
  }

  if (!response.ok) {
    throw Error('Astha API HTTP ' + response.status);
  }

  if (data.success === false || data.status === 'error') {
    throw Error(data.message || 'Astha API could not track this AWB.');
  }

  // Convert common carrier response formats into website tracking events.
  let list =
    data.events ||
    data.tracking ||
    data.history ||
    data.scans ||
    data.data?.events ||
    data.data?.tracking ||
    data.data?.history ||
    data.data?.scans ||
    [];

  if (!Array.isArray(list)) list = [list];

  if (!list.length && (data.status || data.current_status || data.message)) {
    list = [data.data || data];
  }

  const events = list.filter(Boolean).map(item => ({
    status:
      item.status ||
      item.current_status ||
      item.activity ||
      item.status_name ||
      item.description ||
      'Tracking Update',
    location:
      item.location ||
      item.city ||
      item.branch ||
      item.office ||
      '',
    message:
      item.message ||
      item.remarks ||
      item.description ||
      item.activity ||
      '',
    created_at:
      item.date ||
      item.datetime ||
      item.created_at ||
      item.scan_date ||
      item.time ||
      ''
  }));

  return {
    events,
    current_status:
      data.current_status ||
      data.status ||
      data.data?.current_status ||
      data.data?.status ||
      events[0]?.status ||
      'Tracking response received'
  };
}

exports.handler = async e => {
  if (e.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: H, body: '' };
  }

  try {
    const c = cfg();

    if (!c.url || !c.anon || !c.service) {
      return reply(500, {
        error: 'Supabase environment variables are missing.'
      });
    }

    const a = e.queryStringParameters?.action || '';
    let b = {};

    try {
      b = e.body ? JSON.parse(e.body) : {};
    } catch {
      return reply(400, { error: 'Invalid JSON request.' });
    }

    if (a === 'login' && e.httpMethod === 'POST') {
      const s = await sb('/auth/v1/token?grant_type=password', c.anon, {
        method: 'POST',
        body: JSON.stringify({
          email: b.email,
          password: b.password
        })
      });

      if (!allowed(s.user?.email)) {
        return reply(403, {
          error: 'This account is not an authorized Aero Seva admin.'
        });
      }

      return reply(200, { access_token: s.access_token });
    }

    if (a === 'recovery' && e.httpMethod === 'POST') {
      const email = String(b.email || '').trim().toLowerCase();

      if (!allowed(email)) {
        return reply(200, {
          message: 'If registered, a recovery email will be sent.'
        });
      }

      const host = e.headers['x-forwarded-host'] || e.headers.host;
      const origin = process.env.URL || 'https://' + host;

      await sb(
        '/auth/v1/recover?redirect_to=' +
          encodeURIComponent(origin + '/admin/'),
        c.anon,
        {
          method: 'POST',
          body: JSON.stringify({ email })
        }
      );

      return reply(200, { message: 'Recovery email requested.' });
    }

    /* CUSTOMER TRACKING */
    if (a === 'track' && e.httpMethod === 'GET') {
      const bill = String(e.queryStringParameters?.bill || '').trim();

      if (!bill) {
        return reply(400, { error: 'Enter Aero Seva Bill Number.' });
      }

      const rows = await sb(
        '/rest/v1/shipment_mappings?select=*&bill_no=eq.' +
          encodeURIComponent(bill) + '&limit=1',
        c.service
      );

      if (!rows.length) return reply(200, { mapping: null });

      const m = rows[0];

      const ev = await sb(
        '/rest/v1/shipment_tracking_event?select=status,location,message,created_at&bill_no=eq.' +
          encodeURIComponent(bill) + '&order=created_at.desc',
        c.service
      ).catch(() => []);

      // Existing URL tracking remains unchanged.
      if ((m.mode || 'url') === 'url' && m.tracking_url) {
        return reply(200, {
          mapping: { carrier: m.carrier, mode: 'url' },
          tracking_url: safeTrackingUrl(m.tracking_url, m.awb),
          events: ev
        });
      }

      // Astha API tracking is added only for Astha API mappings.
      if (
        m.mode === 'api' &&
        String(m.carrier || '').toLowerCase().includes('astha')
      ) {
        try {
          const result = await asthaTrack(m.awb);

          return reply(200, {
            mapping: { carrier: m.carrier, mode: 'api' },
            events: result.events.length ? result.events : ev,
            status: result.current_status
          });
        } catch (err) {
          return reply(200, {
            mapping: { carrier: m.carrier, mode: 'api' },
            events: ev,
            api_error: err.message,
            status: ev[0]?.status || 'Live tracking is temporarily unavailable.'
          });
        }
      }

      // Existing manual tracking remains unchanged.
      return reply(200, {
        mapping: {
          carrier: m.carrier,
          mode: m.mode || 'manual'
        },
        events: ev,
        status: ev[0]?.status || 'Shipment update'
      });
    }

    if (a === 'update-password' && e.httpMethod === 'POST') {
      const t = await admin(e);

      if (String(b.password || '').length < 8) {
        return reply(400, {
          error: 'Password must be at least 8 characters.'
        });
      }

      await sb('/auth/v1/user', c.anon, {
        method: 'PUT',
        token: t,
        body: JSON.stringify({ password: b.password })
      });

      return reply(200, { updated: true });
    }

    const t = await admin(e);

    if (a === 'list') {
      const rows = await sb(
        '/rest/v1/shipment_mappings?select=*&order=updated_at.desc',
        c.service
      );
      return reply(200, { mappings: rows });
    }

    if (a === 'save' && e.httpMethod === 'POST') {
      const bill = String(b.bill_no || '').trim();
      const carrier = String(b.carrier || '').trim();
      const awb = String(b.awb || '').trim();
      const mode = b.mode || 'url';

      if (!bill || !carrier || !awb) {
        return reply(400, {
          error: 'Bill Number, Courier and AWB are required.'
        });
      }

      const row = {
        bill_no: bill,
        carrier,
        awb,
        mode,
        tracking_url: String(b.tracking_url || '').trim() || null,
        api_provider: String(b.api_provider || '').trim() || null,
        updated_at: new Date().toISOString()
      };

      const path = '/rest/v1/shipment_mappings' +
        (b.id
          ? '?id=eq.' + encodeURIComponent(b.id)
          : '?on_conflict=bill_no');

      const saved = await sb(path, c.service, {
        method: b.id ? 'PATCH' : 'POST',
        body: JSON.stringify(row),
        headers: {
          Prefer: b.id
            ? 'return=representation'
            : 'resolution=merge-duplicates,return=representation'
        }
      });

      return reply(200, { mapping: saved[0] || null });
    }

    if (a === 'delete' && e.httpMethod === 'POST') {
      await sb(
        '/rest/v1/shipment_mappings?id=eq.' + encodeURIComponent(b.id),
        c.service,
        { method: 'DELETE' }
      );

      return reply(200, { deleted: true });
    }

    if (a === 'event' && e.httpMethod === 'POST') {
      if (!b.bill_no || !b.status) {
        return reply(400, {
          error: 'Bill Number and Status are required.'
        });
      }

      await sb('/rest/v1/shipment_tracking_event', c.service, {
        method: 'POST',
        body: JSON.stringify({
          bill_no: b.bill_no,
          status: b.status,
          location: b.location || '',
          message: b.message || ''
        })
      });

      return reply(200, { saved: true });
    }

    return reply(404, { error: 'Unknown API action.' });

  } catch (x) {
    return reply(
      /admin|session/i.test(x.message) ? 401 : 400,
      { error: x.message || 'Unexpected server error.' }
    );
  }
};
