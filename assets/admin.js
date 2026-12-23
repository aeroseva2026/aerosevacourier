
/* Aero Seva International Courier & Cargo - Admin Mapping
 * Matches the current admin/index.html and netlify/functions/api.js.
 * Maps Aero Seva Bill Number -> Courier Partner -> Actual AWB.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const API_URL = '/.netlify/functions/api';
  const EMAIL_KEY = 'aeroSevaAdminEmail';

  const ids = [
    'authArea','dashboard','loginPanel','signupPanel','forgotPanel','recoveryPanel',
    'loginForm','signupForm','forgotForm','recoveryForm','mappingForm','mappingRows',
    'email','password','signupEmail','signupPassword','forgotEmail','newPassword',
    'confirmPassword','recoveryMsg','loginMsg','signupMsg','forgotMsg','logoutBtn',
    'mappingId','bill','carrier','awb','formTitle','formMsg','clearBtn','refreshBtn',
    'mappingSearch','totalCount'
  ];

  const missing = ids.filter((id) => !$(id));

  if (missing.length) {
    console.error('Aero Seva Admin: missing HTML elements:', missing.join(', '));

    const area = $('authArea');

    if (area) {
      const note = document.createElement('p');
      note.style.cssText =
        'padding:12px;color:#b42318;background:#fff1f0;border-radius:8px';
      note.textContent =
        'Admin page setup error. Missing page elements: ' + missing.join(', ');
      area.prepend(note);
    }

    return;
  }

  let accessToken = '';
  let mappings = [];
  let busy = false;

  // Allow typing any courier name, with common partner suggestions.
  const carrier = $('carrier');

  if (carrier.tagName === 'SELECT') {
    const oldOptions = Array.from(carrier.options)
      .map((option) => option.value || option.textContent.trim())
      .filter((value) => value && value !== 'Select courier partner');

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'carrier';
    input.name = 'carrier';
    input.required = true;
    input.maxLength = 40;
    input.placeholder = 'Type courier partner (UPS, FedEx, DHL, etc.)';
    input.setAttribute('list', 'aeroCourierSuggestions');

    const list = document.createElement('datalist');
    list.id = 'aeroCourierSuggestions';

    [
      ...new Set([
        ...oldOptions,
        'UPS', 'FedEx', 'DHL', 'Aramex',
        'Astha', 'SSSI', '7 CEPL', 'M5C',
        'India Post', 'Speed Post', 'DTDC',
        'Blue Dart', 'Other'
      ])
    ].forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      list.appendChild(option);
    });

    carrier.replaceWith(input);
    input.after(list);
  }

  function message(id, text, kind = '') {
    const el = $(id);
    el.textContent = text || '';
    el.className = 'form-message' + (kind ? ' ' + kind : '');
  }

  function showPanel(panelId, text = '', kind = '') {
    $('authArea').hidden = false;
    $('dashboard').hidden = true;

    [
      'loginPanel',
      'signupPanel',
      'forgotPanel',
      'recoveryPanel'
    ].forEach((id) => {
      $(id).hidden = id !== panelId;
    });

    const messageId = {
      loginPanel: 'loginMsg',
      signupPanel: 'signupMsg',
      forgotPanel: 'forgotMsg',
      recoveryPanel: 'recoveryMsg'
    }[panelId];

    if (messageId) message(messageId, text, kind);
  }

  function showDashboard() {
    $('authArea').hidden = true;
    $('dashboard').hidden = false;
    loadMappings();
  }

  function setBusy(button, state, label) {
    if (!button) return;

    if (state) {
      if (!button.dataset.originalLabel) {
        button.dataset.originalLabel = button.textContent;
      }

      button.disabled = true;

      if (label) button.textContent = label;
    } else {
      button.disabled = false;

      if (button.dataset.originalLabel) {
        button.textContent = button.dataset.originalLabel;
      }

      delete button.dataset.originalLabel;
    }
  }

  async function request(action, method = 'GET', payload, token = '') {
    const headers = {
      Accept: 'application/json'
    };

    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    let response;

    try {
      response = await fetch(
        API_URL + '?action=' + encodeURIComponent(action),
        {
          method,
          headers,
          body: payload === undefined ? undefined : JSON.stringify(payload),
          cache: 'no-store'
        }
      );
    } catch (error) {
      throw new Error(
        'Netlify server se connection nahi ho paaya. Internet check karke dobara try karein.'
      );
    }

    const raw = await response.text();
    let data;

    try {
      data = raw ? JSON.parse(raw) : {};
    } catch (error) {
      throw new Error(
        'Netlify API ne invalid response diya (HTTP ' +
        response.status +
        '). Function deployment check karna hoga.'
      );
    }

    if (!response.ok || data.ok === false) {
      throw new Error(
        data.message ||
        data.error ||
        data.msg ||
        ('Request failed (HTTP ' + response.status + ').')
      );
    }

    return data;
  }

  function adminRequest(action, method = 'GET', payload) {
    if (!accessToken) {
      throw new Error('Admin session nahi mili. Dobara login karein.');
    }

    return request(action, method, payload, accessToken);
  }

  // Login / signup / recovery panel navigation.
  document.querySelectorAll('[data-show]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = button.getAttribute('data-show');

      if ([
        'loginPanel',
        'signupPanel',
        'forgotPanel'
      ].includes(panel)) {
        showPanel(panel);
      }
    });
  });

  // ADMIN LOGIN
  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('email').value.trim().toLowerCase();
    const password = $('password').value;

    if (!email || !password) {
      message(
        'loginMsg',
        'Admin email aur password dono bharein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('loginForm').querySelector(
      'button[type="submit"]'
    );

    setBusy(button, true, 'Signing in...');
    message('loginMsg', 'Secure login ho raha hai...');

    try {
      const result = await request(
        'login',
        'POST',
        { email, password }
      );

      accessToken =
        result.session && result.session.access_token
          ? result.session.access_token
          : (result.access_token || '');

      if (!accessToken) {
        throw new Error(
          'Login API se access token nahi mila. Netlify API function ko check karna hoga.'
        );
      }

      try {
        localStorage.setItem(EMAIL_KEY, email);
      } catch (_) {}

      $('password').value = '';

      showDashboard();

    } catch (error) {
      message(
        'loginMsg',
        error.message || 'Login nahi ho paaya.',
        'error'
      );
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // CREATE ADMIN ACCOUNT
  $('signupForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('signupEmail').value.trim().toLowerCase();
    const password = $('signupPassword').value;

    if (password.length < 8) {
      message(
        'signupMsg',
        'Password kam se kam 8 characters ka hona chahiye.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('signupForm').querySelector(
      'button[type="submit"]'
    );

    setBusy(button, true, 'Creating account...');
    message('signupMsg', 'Account request submit ho rahi hai...');

    try {
      const result = await request(
        'signup',
        'POST',
        {
          email,
          password,
          redirectTo: window.location.origin + '/admin/'
        }
      );

      $('signupForm').reset();

      message(
        'signupMsg',
        result.message ||
          'Account request submit ho gayi. Email inbox aur spam check karein.',
        'success'
      );

    } catch (error) {
      message('signupMsg', error.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // FORGOT PASSWORD
  $('forgotForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('forgotEmail').value.trim().toLowerCase();

    busy = true;

    const button = $('forgotForm').querySelector(
      'button[type="submit"]'
    );

    setBusy(button, true, 'Sending link...');
    message('forgotMsg', 'Recovery email bheji ja rahi hai...');

    try {
      const result = await request(
        'forgot-password',
        'POST',
        {
          email,
          redirectTo: window.location.origin + '/admin/'
        }
      );

      message(
        'forgotMsg',
        result.message ||
          'Agar account approved hai, recovery link email par bhej diya gaya hai.',
        'success'
      );

    } catch (error) {
      message('forgotMsg', error.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // PASSWORD RECOVERY
  $('recoveryForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const password = $('newPassword').value;
    const confirm = $('confirmPassword').value;

    if (password.length < 8) {
      message(
        'recoveryMsg',
        'Password kam se kam 8 characters ka hona chahiye.',
        'error'
      );
      return;
    }

    if (password !== confirm) {
      message(
        'recoveryMsg',
        'Dono password ek jaise nahi hain.',
        'error'
      );
      return;
    }

    if (!accessToken) {
      message(
        'recoveryMsg',
        'Recovery session nahi mili ya expire ho gayi. Naya recovery link mangwayein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('recoveryForm').querySelector(
      'button[type="submit"]'
    );

    setBusy(button, true, 'Updating password...');
    message('recoveryMsg', 'Password update ho raha hai...');

    try {
      await request(
        'update-password',
        'POST',
        { password },
        accessToken
      );

      accessToken = '';
      $('recoveryForm').reset();

      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );

      showPanel(
        'loginPanel',
        'Password update ho gaya. Ab naye password se login karein.',
        'success'
      );

    } catch (error) {
      message('recoveryMsg', error.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // RESET MAPPING FORM
  function resetMappingForm() {
    $('mappingForm').reset();
    $('mappingId').value = '';
    $('formTitle').textContent = '＋ Add tracking mapping';
    message('formMsg', '');
  }

  // LOGOUT
  $('logoutBtn').addEventListener('click', () => {
    accessToken = '';
    mappings = [];
    resetMappingForm();

    showPanel(
      'loginPanel',
      'You have been signed out.',
      'success'
    );
  });

  $('clearBtn').addEventListener('click', resetMappingForm);
  $('refreshBtn').addEventListener('click', loadMappings);
  $('mappingSearch').addEventListener('input', renderMappings);

  // SAVE OR UPDATE MAPPING
  $('mappingForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const payload = {
      id: $('mappingId').value.trim() || undefined,
      bill_no: $('bill').value.trim(),
      carrier: $('carrier').value.trim(),
      awb: $('awb').value.trim()
    };

    if (!payload.bill_no || !payload.carrier || !payload.awb) {
      message(
        'formMsg',
        'Bill Number, Courier Partner aur AWB tino bharein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('mappingForm').querySelector(
      'button[type="submit"]'
    );

    setBusy(button, true, 'Saving...');
    message('formMsg', 'Mapping save ho rahi hai...');

    try {
      await adminRequest(
        'admin-save-mapping',
        'POST',
        payload
      );

      resetMappingForm();

      message(
        'formMsg',
        'Mapping successfully save ho gayi.',
        'success'
      );

      await loadMappings();

    } catch (error) {
      message('formMsg', error.message, 'error');
    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // LOAD SAVED MAPPINGS
  async function loadMappings() {
    if (!accessToken) return;

    $('mappingRows').replaceChildren();

    const loadingRow = document.createElement('tr');
    const loadingCell = document.createElement('td');

    loadingCell.colSpan = 4;
    loadingCell.textContent = 'Loading mappings...';

    loadingRow.appendChild(loadingCell);
    $('mappingRows').appendChild(loadingRow);

    try {
      const result = await adminRequest(
        'admin-mappings',
        'GET'
      );

      mappings = Array.isArray(result.mappings)
        ? result.mappings
        : [];

      renderMappings();

    } catch (error) {
      mappings = [];

      renderTableMessage(
        error.message || 'Mappings load nahi ho paayi.'
      );

      if (
        /session is invalid|please sign in again|not authorized/i.test(
          error.message
        )
      ) {
        accessToken = '';

        showPanel(
          'loginPanel',
          error.message,
          'error'
        );
      }
    }
  }

  function renderTableMessage(text) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');

    cell.colSpan = 4;
    cell.textContent = text;

    row.appendChild(cell);
    $('mappingRows').replaceChildren(row);
  }

  function addCell(row, text) {
    const cell = document.createElement('td');
    cell.textContent = text || '—';
    row.appendChild(cell);
  }

  // DISPLAY, SEARCH, EDIT AND DELETE
  function renderMappings() {
    const term = $('mappingSearch').value.trim().toLowerCase();

    const filtered = mappings.filter((item) =>
      [
        item.bill_no,
        item.carrier,
        item.awb
      ].some((value) =>
        String(value || '').toLowerCase().includes(term)
      )
    );

    $('totalCount').textContent = String(mappings.length);

    if (!filtered.length) {
      renderTableMessage(
        term
          ? 'No matching mappings found.'
          : 'Abhi koi mapping save nahi hai.'
      );
      return;
    }

    const fragment = document.createDocumentFragment();

    filtered.forEach((item) => {
      const row = document.createElement('tr');

      addCell(row, item.bill_no);
      addCell(row, item.carrier);
      addCell(row, item.awb);

      const actions = document.createElement('td');

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'link-button';
      edit.textContent = 'Edit';

      edit.addEventListener('click', () => {
        $('mappingId').value = item.id || '';
        $('bill').value = item.bill_no || '';
        $('carrier').value = item.carrier || '';
        $('awb').value = item.awb || '';

        $('formTitle').textContent = 'Edit tracking mapping';

        message(
          'formMsg',
          'Bill ' + (item.bill_no || '') +
          ' edit karein aur Save Mapping dabayein.'
        );

        $('bill').focus();

        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'link-button';
      del.textContent = 'Delete';
      del.style.marginLeft = '12px';

      del.addEventListener('click', async () => {
        if (!item.id) {
          return alert(
            'Record ID nahi mila; delete nahi kar sakte.'
          );
        }

        if (!window.confirm(
          'Bill number ' + item.bill_no +
          ' ki mapping delete karni hai?'
        )) {
          return;
        }

        del.disabled = true;

        try {
          await adminRequest(
            'admin-delete-mapping',
            'POST',
            { id: item.id }
          );

          if ($('mappingId').value === item.id) {
            resetMappingForm();
          }

          await loadMappings();

          message(
            'formMsg',
            'Mapping delete ho gayi.',
            'success'
          );

        } catch (error) {
          alert('Delete nahi hua: ' + error.message);
          del.disabled = false;
        }
      });

      actions.append(edit, del);
      row.appendChild(actions);
      fragment.appendChild(row);
    });

    $('mappingRows').replaceChildren(fragment);
  }

  // Restore email only. Never store password or admin token in local storage.
  try {
    const savedEmail = localStorage.getItem(EMAIL_KEY);

    if (savedEmail) {
      $('email').value = savedEmail;
    }
  } catch (_) {}

  // Supabase recovery URL: #type=recovery&access_token=...
  function checkRecoveryLink() {
    const hash = new URLSearchParams(
      window.location.hash.replace(/^#/, '')
    );

    const error =
      hash.get('error_description') ||
      hash.get('error');

    if (error) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );

      showPanel(
        'loginPanel',
        error.replace(/\+/g, ' '),
        'error'
      );

      return true;
    }

    if (
      hash.get('type') === 'recovery' &&
      hash.get('access_token')
    ) {
      accessToken = hash.get('access_token');

      showPanel(
        'recoveryPanel',
        'Recovery link verified. Ab naya password set karein.'
      );

      return true;
    }

    return false;
  }

  if (!checkRecoveryLink()) {
    showPanel('loginPanel');
  }

})();
