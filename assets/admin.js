

/* Aero Seva International Courier & Cargo - Admin Mapping Panel
 * Compatible with the current admin/index.html and netlify/functions/api.js.
 * Admins map: Aero Seva Bill Number -> Courier Partner -> Courier AWB.
 * Never place Supabase keys or secrets in this browser file.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const API_URL = '/.netlify/functions/api';
  const ADMIN_EMAIL_KEY = 'aeroSevaAdminEmail';

  const authArea = $('authArea');
  const dashboard = $('dashboard');
  const loginPanel = $('loginPanel');
  const signupPanel = $('signupPanel');
  const forgotPanel = $('forgotPanel');
  const recoveryPanel = $('recoveryPanel');
  const loginForm = $('loginForm');
  const signupForm = $('signupForm');
  const forgotForm = $('forgotForm');
  const recoveryForm = $('recoveryForm');
  const mappingForm = $('mappingForm');
  const mappingRows = $('mappingRows');

  const requiredElements = [
    authArea, dashboard, loginPanel, signupPanel, forgotPanel, recoveryPanel,
    loginForm, signupForm, forgotForm, recoveryForm, mappingForm, mappingRows,
    $('email'), $('password'), $('signupEmail'), $('signupPassword'),
    $('forgotEmail'), $('newPassword'), $('confirmPassword'), $('recoveryMsg'),
    $('loginMsg'), $('signupMsg'), $('forgotMsg'), $('logoutBtn'), $('mappingId'),
    $('bill'), $('carrier'), $('awb'), $('formTitle'), $('formMsg'), $('clearBtn'),
    $('refreshBtn'), $('mappingSearch'), $('totalCount')
  ];

  if (requiredElements.some((element) => !element)) {
    console.error('Aero Seva Admin: admin/index.html is missing one or more required elements.');
    return;
  }

  let accessToken = '';
  let mappings = [];
  let isBusy = false;

  // Allow typing any courier partner, with common courier suggestions.
  const oldCarrier = $('carrier');

  if (oldCarrier.tagName === 'SELECT') {
    const options = Array.from(oldCarrier.options)
      .map((option) => option.value || option.textContent.trim())
      .filter((value) => value && value !== 'Select courier partner');

    const carrierInput = document.createElement('input');
    carrierInput.type = 'text';
    carrierInput.id = 'carrier';
    carrierInput.name = 'carrier';
    carrierInput.required = true;
    carrierInput.maxLength = 40;
    carrierInput.placeholder = 'Type or select courier partner';
    carrierInput.setAttribute('list', 'aeroCourierOptions');

    const list = document.createElement('datalist');
    list.id = 'aeroCourierOptions';

    [...new Set([
      ...options, 'UPS', 'FedEx', 'DHL', 'Aramex',
      'India Post', 'Speed Post', 'Astha', 'SSSI',
      '7 CEPL', 'M5C', 'DTDC', 'Blue Dart', 'Other'
    ])].forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      list.appendChild(option);
    });

    oldCarrier.replaceWith(carrierInput);
    carrierInput.after(list);
  }

  function setMessage(id, message, type) {
    const element = $(id);
    if (!element) return;

    element.textContent = message || '';
    element.className = 'form-message' + (type ? ' ' + type : '');
  }

  function setButtonBusy(button, busy, busyLabel) {
    if (!button) return;

    if (busy) {
      if (!button.dataset.originalLabel) {
        button.dataset.originalLabel = button.textContent;
      }

      button.disabled = true;

      if (busyLabel) {
        button.textContent = busyLabel;
      }
    } else {
      button.disabled = false;

      if (button.dataset.originalLabel) {
        button.textContent = button.dataset.originalLabel;
      }

      delete button.dataset.originalLabel;
    }
  }

  async function apiRequest(action, method, payload, token) {
    const headers = { Accept: 'application/json' };

    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const bearer = token === undefined ? accessToken : token;

    if (bearer) {
      headers.Authorization = 'Bearer ' + bearer;
    }

    let response;

    try {
      response = await fetch(
        API_URL + '?action=' + encodeURIComponent(action),
        {
          method: method || 'GET',
          headers,
          body: payload === undefined ? undefined : JSON.stringify(payload),
          cache: 'no-store'
        }
      );
    } catch (error) {
      throw new Error(
        'Server se connection nahi ho paaya. Internet check karke dobara koshish karein.'
      );
    }

    const raw = await response.text();
    let result;

    try {
      result = raw ? JSON.parse(raw) : {};
    } catch (error) {
      throw new Error(
        'Server ka response samajh nahi aaya (HTTP ' +
        response.status +
        '). Netlify API deployment check karna hoga.'
      );
    }

    if (!response.ok || result.ok === false) {
      const message =
        result.message ||
        result.error ||
        'Request failed (HTTP ' + response.status + ').';

      if (
        response.status === 401 ||
        /session is invalid|please sign in again/i.test(message)
      ) {
        accessToken = '';
      }

      throw new Error(message);
    }

    return result;
  }

  function showAuthPanel(panel, message, type) {
    authArea.hidden = false;
    dashboard.hidden = true;

    [loginPanel, signupPanel, forgotPanel, recoveryPanel].forEach((item) => {
      item.hidden = item !== panel;
    });

    if (panel === loginPanel) {
      setMessage('loginMsg', message || '', type);
    }

    if (panel === signupPanel) {
      setMessage('signupMsg', message || '', type);
    }

    if (panel === forgotPanel) {
      setMessage('forgotMsg', message || '', type);
    }

    if (panel === recoveryPanel) {
      setMessage('recoveryMsg', message || '', type);
    }
  }

  function showDashboard() {
    authArea.hidden = true;
    dashboard.hidden = false;
    loadMappings();
  }

  // Login, signup and forgot-password panel navigation.
  document.querySelectorAll('[data-show]').forEach((button) => {
    button.addEventListener('click', () => {
      const target = $(button.getAttribute('data-show'));

      if (target) {
        showAuthPanel(target);
      }
    });
  });

  // ADMIN LOGIN
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isBusy) return;

    const email = $('email').value.trim().toLowerCase();
    const password = $('password').value;

    if (!email || !password) {
      return setMessage(
        'loginMsg',
        'Admin email aur password dono bharein.',
        'error'
      );
    }

    isBusy = true;

    const button = loginForm.querySelector('button[type="submit"]');

    setButtonBusy(button, true, 'Signing in...');
    setMessage('loginMsg', 'Secure login ho raha hai...');

    try {
      const result = await apiRequest(
        'login',
        'POST',
        { email, password },
        ''
      );

      accessToken =
        result.session && result.session.access_token
          ? result.session.access_token
          : result.access_token;

      if (!accessToken) {
        throw new Error(
          'Login response mein access token nahi mila. Netlify API function check karna hoga.'
        );
      }

      try {
        localStorage.setItem(ADMIN_EMAIL_KEY, email);
      } catch (_) {}

      $('password').value = '';

      showDashboard();

    } catch (error) {
      setMessage(
        'loginMsg',
        error.message || 'Login nahi ho paaya.',
        'error'
      );
    } finally {
      isBusy = false;
      setButtonBusy(button, false);
    }
  });

  // CREATE ADMIN ACCOUNT
  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isBusy) return;

    const email = $('signupEmail').value.trim().toLowerCase();
    const password = $('signupPassword').value;

    if (password.length < 8) {
      return setMessage(
        'signupMsg',
        'Password kam se kam 8 characters ka hona chahiye.',
        'error'
      );
    }

    isBusy = true;

    const button = signupForm.querySelector('button[type="submit"]');

    setButtonBusy(button, true, 'Creating account...');
    setMessage('signupMsg', 'Account request submit ho rahi hai...');

    try {
      const result = await apiRequest(
        'signup',
        'POST',
        {
          email,
          password,
          redirectTo: window.location.origin + '/admin/'
        },
        ''
      );

      signupForm.reset();

      setMessage(
        'signupMsg',
        result.message ||
          'Account request submit ho gayi. Email inbox/spam check karein.',
        'success'
      );

    } catch (error) {
      setMessage('signupMsg', error.message, 'error');
    } finally {
      isBusy = false;
      setButtonBusy(button, false);
    }
  });

  // FORGOT PASSWORD
  forgotForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isBusy) return;

    const email = $('forgotEmail').value.trim().toLowerCase();

    isBusy = true;

    const button = forgotForm.querySelector('button[type="submit"]');

    setButtonBusy(button, true, 'Sending link...');
    setMessage('forgotMsg', 'Recovery email bheji ja rahi hai...');

    try {
      const result = await apiRequest(
        'forgot-password',
        'POST',
        {
          email,
          redirectTo: window.location.origin + '/admin/'
        },
        ''
      );

      setMessage(
        'forgotMsg',
        result.message ||
          'Agar account approved aur registered hai, recovery link email par bhej diya gaya hai.',
        'success'
      );

    } catch (error) {
      setMessage('forgotMsg', error.message, 'error');
    } finally {
      isBusy = false;
      setButtonBusy(button, false);
    }
  });

  // CHECK SUPABASE PASSWORD RECOVERY LINK
  function checkRecoveryLink() {
    if (!window.location.hash || window.location.hash.length < 2) {
      return false;
    }

    const params = new URLSearchParams(window.location.hash.slice(1));

    const error =
      params.get('error_description') ||
      params.get('error');

    const type = params.get('type');
    const token = params.get('access_token');

    if (error) {
      showAuthPanel(
        loginPanel,
        error.replace(/\+/g, ' '),
        'error'
      );

      return true;
    }

    if (type === 'recovery' && token) {
      accessToken = token;

      showAuthPanel(
        recoveryPanel,
        'Recovery link verified. Ab naya password set karein.'
      );

      return true;
    }

    return false;
  }

  // UPDATE PASSWORD
  recoveryForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isBusy) return;

    const password = $('newPassword').value;
    const confirmPassword = $('confirmPassword').value;

    if (password.length < 8) {
      return setMessage(
        'recoveryMsg',
        'Password kam se kam 8 characters ka hona chahiye.',
        'error'
      );
    }

    if (password !== confirmPassword) {
      return setMessage(
        'recoveryMsg',
        'Dono password ek jaise nahi hain.',
        'error'
      );
    }

    if (!accessToken) {
      return setMessage(
        'recoveryMsg',
        'Recovery session expire ho gayi. Naya recovery link mangwayein.',
        'error'
      );
    }

    isBusy = true;

    const button = recoveryForm.querySelector('button[type="submit"]');

    setButtonBusy(button, true, 'Updating password...');
    setMessage('recoveryMsg', 'Password update ho raha hai...');

    try {
      await apiRequest(
        'update-password',
        'POST',
        { password },
        accessToken
      );

      accessToken = '';
      recoveryForm.reset();

      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );

      showAuthPanel(
        loginPanel,
        'Password update ho gaya. Ab naye password se sign in karein.',
        'success'
      );

    } catch (error) {
      setMessage('recoveryMsg', error.message, 'error');
    } finally {
      isBusy = false;
      setButtonBusy(button, false);
    }
  });

  // RESET MAPPING FORM
  function resetMappingForm() {
    mappingForm.reset();

    $('mappingId').value = '';
    $('formTitle').textContent = '＋ Add tracking mapping';

    setMessage('formMsg', '');
  }

  $('clearBtn').addEventListener('click', resetMappingForm);

  $('refreshBtn').addEventListener('click', loadMappings);

  $('mappingSearch').addEventListener('input', renderMappings);

  // LOGOUT
  $('logoutBtn').addEventListener('click', () => {
    accessToken = '';
    mappings = [];

    resetMappingForm();

    showAuthPanel(
      loginPanel,
      'You have been signed out.',
      'success'
    );
  });

  // SAVE OR UPDATE BILL-TO-AWB MAPPING
  mappingForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isBusy) return;

    const payload = {
      id: $('mappingId').value.trim() || undefined,
      bill_no: $('bill').value.trim(),
      carrier: $('carrier').value.trim(),
      awb: $('awb').value.trim()
    };

    if (!payload.bill_no || !payload.carrier || !payload.awb) {
      setMessage(
        'formMsg',
        'Bill Number, Courier Partner aur AWB tino bharna zaroori hai.',
        'error'
      );

      return;
    }

    isBusy = true;

    const button = mappingForm.querySelector('button[type="submit"]');

    setButtonBusy(button, true, 'Saving...');
    setMessage('formMsg', 'Mapping save ho rahi hai...');

    try {
      await apiRequest(
        'admin-save-mapping',
        'POST',
        payload
      );

      resetMappingForm();

      setMessage(
        'formMsg',
        'Mapping successfully save ho gayi.',
        'success'
      );

      await loadMappings();

    } catch (error) {
      setMessage('formMsg', error.message, 'error');
    } finally {
      isBusy = false;
      setButtonBusy(button, false);
    }
  });

  // LOAD SAVED MAPPINGS
  async function loadMappings() {
    if (!accessToken) return;

    mappingRows.innerHTML =
      '<tr><td colspan="4">Loading mappings...</td></tr>';

    try {
      const result = await apiRequest(
        'admin-mappings',
        'GET'
      );

      mappings = Array.isArray(result.mappings)
        ? result.mappings
        : [];

      renderMappings();

    } catch (error) {
      mappingRows.innerHTML = '';

      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 4;
      cell.textContent =
        error.message || 'Mappings load nahi ho paayi.';

      row.appendChild(cell);
      mappingRows.appendChild(row);

      if (
        /session is invalid|please sign in again|not authorized/i.test(error.message)
      ) {
        accessToken = '';

        showAuthPanel(
          loginPanel,
          error.message,
          'error'
        );
      }
    }
  }

  function addCell(row, value) {
    const cell = document.createElement('td');

    cell.textContent = value || '—';

    row.appendChild(cell);

    return cell;
  }

  // DISPLAY, SEARCH AND EDIT MAPPINGS
  function renderMappings() {
    const query = $('mappingSearch').value.trim().toLowerCase();

    const visible = mappings.filter((item) =>
      [item.bill_no, item.carrier, item.awb].some((value) =>
        String(value || '').toLowerCase().includes(query)
      )
    );

    $('totalCount').textContent = String(mappings.length);

    mappingRows.replaceChildren();

    if (!visible.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 4;

      cell.textContent = query
        ? 'No matching mappings found.'
        : 'Abhi koi mapping save nahi hai.';

      row.appendChild(cell);
      mappingRows.appendChild(row);

      return;
    }

    visible.forEach((item) => {
      const row = document.createElement('tr');

      addCell(row, item.bill_no);
      addCell(row, item.carrier);
      addCell(row, item.awb);

      const actions = document.createElement('td');

      // EDIT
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

        setMessage(
          'formMsg',
          'Bill ' + (item.bill_no || '') +
            ' edit kar rahe hain. Changes karke Save Mapping dabayein.'
        );

        $('bill').focus();

        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      });

      // DELETE
      const remove = document.createElement('button');

      remove.type = 'button';
      remove.className = 'link-button';
      remove.textContent = 'Delete';
      remove.style.marginLeft = '12px';

      remove.addEventListener('click', async () => {
        if (!item.id) {
          return alert(
            'Is mapping ka record ID nahi mila, delete nahi kar sakte.'
          );
        }

        if (
          !window.confirm(
            'Bill number ' + item.bill_no +
            ' ki mapping delete karni hai?'
          )
        ) {
          return;
        }

        remove.disabled = true;

        try {
          await apiRequest(
            'admin-delete-mapping',
            'POST',
            { id: item.id }
          );

          if ($('mappingId').value === item.id) {
            resetMappingForm();
          }

          await loadMappings();

          setMessage(
            'formMsg',
            'Mapping delete ho gayi.',
            'success'
          );

        } catch (error) {
          alert('Delete nahi hua: ' + error.message);

          remove.disabled = false;
        }
      });

      actions.append(edit, remove);

      row.appendChild(actions);

      mappingRows.appendChild(row);
    });
  }

  // Remember email only. Never save the password in browser storage.
  try {
    const savedEmail = localStorage.getItem(ADMIN_EMAIL_KEY);

    if (savedEmail) {
      $('email').value = savedEmail;
    }
  } catch (_) {}

  // Start on login screen, unless this is a password recovery link.
  if (!checkRecoveryLink()) {
    showAuthPanel(loginPanel);
  }

})();
