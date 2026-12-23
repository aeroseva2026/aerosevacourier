
/* Aero Seva Courier Admin - mapping-only panel.
   Compatible with Aero Seva Courier admin/index.html
*/
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const apiBase = (window.AERO_CONFIG && window.AERO_CONFIG.apiBase)
    ? String(window.AERO_CONFIG.apiBase).replace(/\/$/, '')
    : '/.netlify/functions/api';

  const authCard = $('authCard');
  const dashboard = $('dashboard');
  const loginForm = $('loginForm');
  const recoveryForm = $('recoveryForm');
  const forgotBtn = $('forgotBtn');
  const authMessage = $('authMessage');
  const mappingForm = $('mappingForm');
  const mappingList = $('mappingList');

  const required = [
    authCard, dashboard, loginForm, recoveryForm, forgotBtn,
    authMessage, mappingForm, mappingList, $('email'), $('password'),
    $('newPassword'), $('logoutBtn'), $('mappingId'), $('mapBill'),
    $('mapCarrier'), $('mapAwb'), $('formTitle'), $('formMessage'),
    $('clearBtn'), $('searchMappings'), $('recordCount')
  ];

  if (required.some((el) => !el)) {
    console.error('Aero Seva Courier: Admin HTML does not match admin.js.');
    if (authMessage) {
      authMessage.textContent =
        'Admin page files do not match. Please check admin/index.html.';
    }
    return;
  }

  let accessToken = '';
  let recoveryToken = '';
  let mappings = [];
  let busy = false;

  function message(id, text, kind = '') {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = `message ${kind}`.trim();
  }

  function setBusy(button, value, label) {
    if (!button) return;

    if (value) {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent;
      }
      button.disabled = true;
      if (label) button.textContent = label;
    } else {
      button.disabled = false;
      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
      }
      delete button.dataset.originalText;
    }
  }

  async function request(action, method = 'GET', payload, token = accessToken) {
    const headers = { Accept: 'application/json' };

    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    let response;

    try {
      response = await fetch(
        `${apiBase}?action=${encodeURIComponent(action)}`,
        {
          method,
          headers,
          body: payload === undefined ? undefined : JSON.stringify(payload),
          cache: 'no-store',
          signal: controller.signal
        }
      );
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error(
          'Server response timed out. Check the Netlify deployment and try again.'
        );
      }
      throw new Error(
        'Cannot connect to Aero Seva Courier server. Check your internet connection.'
      );
    } finally {
      clearTimeout(timeout);
    }

    const raw = await response.text();
    let data = {};

    try {
      data = raw ? JSON.parse(raw) : {};
    } catch (_) {
      throw new Error(`Invalid server response (HTTP ${response.status}).`);
    }

    if (!response.ok) {
      throw new Error(
        data.error || data.message || `Request failed (HTTP ${response.status}).`
      );
    }

    return data;
  }

  function showLogin(text = '', kind = '') {
    dashboard.classList.add('hidden');
    authCard.classList.remove('hidden');
    loginForm.classList.remove('hidden');
    recoveryForm.classList.add('hidden');
    forgotBtn.classList.remove('hidden');
    message('authMessage', text, kind);
  }

  function showDashboard() {
    authCard.classList.add('hidden');
    dashboard.classList.remove('hidden');
    loadMappings();
  }

  function resetForm() {
    mappingForm.reset();
    $('mappingId').value = '';
    $('formTitle').textContent = 'Add New Mapping';
    message('formMessage', '');
  }

  function recoveryUrl() {
    return `${window.location.origin}/admin/`;
  }

  // ADMIN LOGIN
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('email').value.trim().toLowerCase();
    const password = $('password').value;

    if (!email || !password) {
      message('authMessage', 'Enter your admin email and password.', 'error');
      return;
    }

    busy = true;
    const button = loginForm.querySelector('button[type="submit"]');

    setBusy(button, true, 'Signing in...');
    message('authMessage', 'Connecting securely...');

    try {
      const result = await request(
        'login',
        'POST',
        { email, password },
        ''
      );

      accessToken =
        result.access_token ||
        result.session?.access_token ||
        '';

      if (!accessToken) {
        throw new Error(
          'Login response did not contain a session token. Check Netlify API configuration.'
        );
      }

      $('password').value = '';
      message('authMessage', '');
      showDashboard();

    } catch (err) {
      message(
        'authMessage',
        err.message || 'Login failed. Please try again.',
        'error'
      );
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // FORGOT PASSWORD
  forgotBtn.addEventListener('click', async () => {
    if (busy) return;

    const email = $('email').value.trim().toLowerCase();

    if (!email) {
      message(
        'authMessage',
        'Enter your admin email first, then select Forgot Password.',
        'error'
      );
      return;
    }

    busy = true;
    setBusy(forgotBtn, true, 'Sending...');
    message('authMessage', 'Requesting password recovery...');

    try {
      const result = await request(
        'recovery',
        'POST',
        { email, redirectTo: recoveryUrl() },
        ''
      );

      message(
        'authMessage',
        result.message || 'Recovery email requested. Check your inbox.',
        'success'
      );

    } catch (err) {
      message('authMessage', err.message, 'error');
    } finally {
      busy = false;
      setBusy(forgotBtn, false);
    }
  });

  // PASSWORD RECOVERY LINK
  function detectRecovery() {
    const params = new URLSearchParams(
      window.location.hash.replace(/^#/, '')
    );

    const type = params.get('type');
    const token = params.get('access_token');
    const error =
      params.get('error_description') || params.get('error');

    if (error) {
      history.replaceState(
        null,
        '',
        location.pathname + location.search
      );

      showLogin(
        decodeURIComponent(error.replace(/\+/g, ' ')),
        'error'
      );
      return true;
    }

    if (type === 'recovery' && token) {
      recoveryToken = token;
      loginForm.classList.add('hidden');
      forgotBtn.classList.add('hidden');
      recoveryForm.classList.remove('hidden');

      message(
        'authMessage',
        'Recovery link verified. Enter your new password.'
      );
      return true;
    }

    return false;
  }

  recoveryForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const password = $('newPassword').value;

    if (password.length < 8) {
      message(
        'authMessage',
        'Password must be at least 8 characters.',
        'error'
      );
      return;
    }

    if (!recoveryToken) {
      message(
        'authMessage',
        'Recovery session is missing. Request a new recovery email.',
        'error'
      );
      return;
    }

    busy = true;
    const button = recoveryForm.querySelector('button[type="submit"]');

    setBusy(button, true, 'Updating...');

    try {
      await request(
        'update-password',
        'POST',
        { password },
        recoveryToken
      );

      recoveryToken = '';
      $('newPassword').value = '';

      history.replaceState(null, '', location.pathname);

      showLogin(
        'Password updated. Please sign in with your new password.',
        'success'
      );

    } catch (err) {
      message('authMessage', err.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // LOGOUT
  $('logoutBtn').addEventListener('click', () => {
    accessToken = '';
    mappings = [];
    $('password').value = '';
    resetForm();
    showLogin('You have been signed out.', 'success');
  });

  $('clearBtn').addEventListener('click', resetForm);
  $('searchMappings').addEventListener('input', renderMappings);

  // SAVE MAPPING
  mappingForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const payload = {
      id: $('mappingId').value.trim() || undefined,
      bill_no: $('mapBill').value.trim(),
      carrier: $('mapCarrier').value.trim(),
      awb: $('mapAwb').value.trim()
    };

    if (!payload.bill_no || !payload.carrier || !payload.awb) {
      message(
        'formMessage',
        'Enter Bill Number, Service Provider and AWB Number.',
        'error'
      );
      return;
    }

    busy = true;
    const button = mappingForm.querySelector('button[type="submit"]');

    setBusy(button, true, 'Saving...');
    message('formMessage', 'Saving mapping...');

    try {
      await request('save', 'POST', payload);

      message('formMessage', 'Mapping saved successfully.', 'success');

      resetForm();
      await loadMappings();

    } catch (err) {
      message('formMessage', err.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // LOAD SAVED MAPPINGS
  async function loadMappings() {
    mappingList.textContent = 'Loading saved mappings...';

    try {
      const result = await request('list');

      mappings = Array.isArray(result.mappings)
        ? result.mappings
        : [];

      renderMappings();

    } catch (err) {
      mappings = [];
      mappingList.textContent = err.message;

      if (
        /sign in again|session missing|session invalid|unauthorized|admin access denied/i
          .test(err.message)
      ) {
        showLogin(`${err.message} Please sign in again.`, 'error');
      }
    }
  }

  function line(label, value) {
    const p = document.createElement('p');
    const small = document.createElement('small');
    const strong = document.createElement('b');

    small.textContent = label;
    strong.textContent = value || '—';

    p.append(small, strong);
    return p;
  }

  // DISPLAY MAPPINGS
  function renderMappings() {
    const query = $('searchMappings').value.trim().toLowerCase();

    const rows = mappings.filter((m) =>
      [m.bill_no, m.carrier, m.awb].some((v) =>
        String(v || '').toLowerCase().includes(query)
      )
    );

    $('recordCount').textContent = String(mappings.length);
    mappingList.replaceChildren();

    if (!rows.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = query
        ? 'No matching mappings found.'
        : 'No mappings saved yet. Add your first mapping.';

      mappingList.append(p);
      return;
    }

    rows.forEach((m) => {
      const card = document.createElement('article');
      card.className = 'mapping-card';

      const info = document.createElement('div');

      info.append(
        line('Aero Seva Bill Number', m.bill_no),
        line('Service Provider', m.carrier),
        line('AWB / Tracking Number', m.awb)
      );

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'text-btn';
      edit.textContent = 'Edit';

      edit.addEventListener('click', () => {
        $('mappingId').value = m.id || '';
        $('mapBill').value = m.bill_no || '';
        $('mapCarrier').value = m.carrier || '';
        $('mapAwb').value = m.awb || '';
        $('formTitle').textContent = 'Edit Mapping';
        $('mapBill').focus();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'text-btn danger';
      del.textContent = 'Delete';

      del.addEventListener('click', async () => {
        if (!m.id || !confirm(`Delete mapping for bill ${m.bill_no}?`)) {
          return;
        }

        del.disabled = true;

        try {
          await request('delete', 'POST', { id: m.id });
          await loadMappings();
        } catch (err) {
          alert(err.message);
          del.disabled = false;
        }
      });

      actions.append(edit, del);
      card.append(info, actions);
      mappingList.append(card);
    });
  }

  if (!detectRecovery()) {
    showLogin();
  }
})();
