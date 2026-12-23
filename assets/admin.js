

/* =====================================================
   AERO SEVA INTERNATIONAL COURIER & CARGO
   ADMIN MAPPING PANEL
   Compatible with current Netlify API and Supabase
   File: assets/admin.js
===================================================== */

(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  const API = '/.netlify/functions/api';

  let accessToken = '';
  let recoveryToken = '';
  let mappings = [];
  let busy = false;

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

  // Check that the correct admin HTML is installed.
  const required = [
    authArea, dashboard, loginPanel, signupPanel,
    forgotPanel, recoveryPanel, loginForm, signupForm,
    forgotForm, recoveryForm, mappingForm, mappingRows,
    $('email'), $('password'), $('bill'), $('carrier'),
    $('awb'), $('mappingId'), $('loginMsg'),
    $('signupMsg'), $('forgotMsg'), $('recoveryMsg'),
    $('formMsg'), $('mappingSearch'), $('totalCount'),
    $('logoutBtn'), $('clearBtn'), $('refreshBtn')
  ];

  if (required.some(element => !element)) {
    console.error(
      'Aero Seva Admin: HTML elements are missing. Please use the matching admin/index.html.'
    );
    return;
  }

  // -----------------------------------------------------
  // COURIER PARTNER INPUT
  // -----------------------------------------------------

  // Convert the fixed dropdown into a searchable,
  // manually editable courier partner field.

  let carrier = $('carrier');

  if (carrier.tagName === 'SELECT') {
    const input = document.createElement('input');

    input.id = 'carrier';
    input.name = carrier.name || 'carrier';
    input.required = true;
    input.maxLength = 40;
    input.placeholder = 'Select or type courier partner';
    input.setAttribute('list', 'courierSuggestions');
    input.autocomplete = 'off';

    carrier.parentNode.replaceChild(input, carrier);
    carrier = input;
  }

  const courierList = document.createElement('datalist');
  courierList.id = 'courierSuggestions';

  [
    'UPS',
    'FedEx',
    'DHL',
    'Aramex',
    'India Post',
    'Speed Post',
    'Astha',
    'SSSI',
    '7 CEPL',
    'M5C',
    'DTDC',
    'Blue Dart',
    'Other'
  ].forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    courierList.appendChild(option);
  });

  document.body.appendChild(courierList);
  carrier.setAttribute('list', 'courierSuggestions');

  // -----------------------------------------------------
  // GENERAL HELPERS
  // -----------------------------------------------------

  function message(id, text, type = '') {
    const element = $(id);
    if (!element) return;

    element.textContent = text || '';
    element.className = 'form-message';

    if (type) element.classList.add(type);
  }

  function setBusy(button, state, text = '') {
    if (!button) return;

    if (state) {
      button.dataset.oldText = button.textContent;
      button.disabled = true;

      if (text) button.textContent = text;
    } else {
      button.disabled = false;

      if (button.dataset.oldText) {
        button.textContent = button.dataset.oldText;
        delete button.dataset.oldText;
      }
    }
  }

  function getRecoveryRedirect() {
    return window.location.origin + '/admin/';
  }

  // -----------------------------------------------------
  // NETLIFY API REQUEST
  // -----------------------------------------------------

  async function apiRequest(
    action,
    method = 'GET',
    data = undefined,
    token = accessToken
  ) {
    const url = API + '?action=' + encodeURIComponent(action);

    const headers = {
      Accept: 'application/json'
    };

    if (data !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    let response;

    try {
      response = await fetch(url, {
        method,
        headers,
        body: data === undefined
          ? undefined
          : JSON.stringify(data),
        cache: 'no-store'
      });
    } catch (error) {
      throw new Error(
        'Unable to connect to Aero Seva server. Please check your internet connection.'
      );
    }

    const raw = await response.text();

    let result = {};

    try {
      result = raw ? JSON.parse(raw) : {};
    } catch (error) {
      throw new Error(
        'Server returned an invalid response. Please check Netlify deployment.'
      );
    }

    if (!response.ok) {
      const errorMessage =
        result.message ||
        result.error ||
        'Request failed. HTTP ' + response.status;

      if (response.status === 401) {
        accessToken = '';
      }

      throw new Error(errorMessage);
    }

    return result;
  }

  // -----------------------------------------------------
  // AUTHENTICATION PANELS
  // -----------------------------------------------------

  function showAuthPanel(panelName) {
    [
      loginPanel,
      signupPanel,
      forgotPanel,
      recoveryPanel
    ].forEach(panel => {
      panel.hidden = true;
    });

    const selected = $(panelName);

    if (selected) selected.hidden = false;
  }

  document.querySelectorAll('[data-show]').forEach(button => {
    button.addEventListener('click', () => {
      const panel = button.dataset.show;
      showAuthPanel(panel);
    });
  });

  function showLogin(text = '', type = '') {
    dashboard.hidden = true;
    authArea.hidden = false;

    showAuthPanel('loginPanel');
    message('loginMsg', text, type);
  }

  function showDashboard() {
    authArea.hidden = true;
    dashboard.hidden = false;

    loadMappings();
  }

  // -----------------------------------------------------
  // PASSWORD RECOVERY LINK
  // -----------------------------------------------------

  function detectRecoveryLink() {
    const params = new URLSearchParams(
      window.location.hash.replace(/^#/, '')
    );

    const token = params.get('access_token');
    const type = params.get('type');
    const error = params.get('error_description') ||
                  params.get('error');

    if (error) {
      history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );

      showLogin(
        decodeURIComponent(error.replace(/\+/g, ' ')),
        'error'
      );

      return true;
    }

    if (type === 'recovery' && token) {
      recoveryToken = token;

      showAuthPanel('recoveryPanel');

      message(
        'recoveryMsg',
        'Recovery link verified. Enter your new password.',
        'success'
      );

      return true;
    }

    return false;
  }

  // -----------------------------------------------------
  // ADMIN LOGIN
  // -----------------------------------------------------

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (busy) return;

    const email = $('email').value.trim().toLowerCase();
    const password = $('password').value;

    if (!email || !password) {
      message(
        'loginMsg',
        'Please enter your email and password.',
        'error'
      );
      return;
    }

    const button = loginForm.querySelector(
      'button[type="submit"]'
    );

    busy = true;
    setBusy(button, true, 'Signing in...');

    message('loginMsg', 'Verifying admin account...');

    try {
      const result = await apiRequest(
        'login',
        'POST',
        { email, password },
        ''
      );

      accessToken =
        result.session?.access_token ||
        result.access_token ||
        '';

      if (!accessToken) {
        throw new Error(
          'Login succeeded but access token was not returned.'
        );
      }

      $('password').value = '';

      message('loginMsg', '');
      showDashboard();

    } catch (error) {
      message('loginMsg', error.message, 'error');

    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // -----------------------------------------------------
  // CREATE ADMIN ACCOUNT
  // -----------------------------------------------------

  signupForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (busy) return;

    const email = $('signupEmail').value.trim().toLowerCase();
    const password = $('signupPassword').value;

    if (password.length < 8) {
      message(
        'signupMsg',
        'Password must contain at least 8 characters.',
        'error'
      );
      return;
    }

    const button = signupForm.querySelector(
      'button[type="submit"]'
    );

    busy = true;
    setBusy(button, true, 'Creating account...');

    message('signupMsg', 'Submitting account request...');

    try {
      const result = await apiRequest(
        'signup',
        'POST',
        {
          email,
          password,
          redirectTo: getRecoveryRedirect()
        },
        ''
      );

      message(
        'signupMsg',
        result.message ||
        'Account request submitted. Check your email.',
        'success'
      );

      signupForm.reset();

    } catch (error) {
      message('signupMsg', error.message, 'error');

    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // -----------------------------------------------------
  // FORGOT PASSWORD
  // -----------------------------------------------------

  forgotForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (busy) return;

    const email = $('forgotEmail').value.trim().toLowerCase();

    if (!email) {
      message('forgotMsg', 'Enter your admin email.', 'error');
      return;
    }

    const button = forgotForm.querySelector(
      'button[type="submit"]'
    );

    busy = true;
    setBusy(button, true, 'Sending...');

    message('forgotMsg', 'Sending recovery email...');

    try {
      const result = await apiRequest(
        'forgot-password',
        'POST',
        {
          email,
          redirectTo: getRecoveryRedirect()
        },
        ''
      );

      message(
        'forgotMsg',
        result.message ||
        'Recovery email sent if the account is registered.',
        'success'
      );

    } catch (error) {
      message('forgotMsg', error.message, 'error');

    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // -----------------------------------------------------
  // UPDATE PASSWORD
  // -----------------------------------------------------

  recoveryForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (busy) return;

    const password = $('newPassword').value;
    const confirmPassword = $('confirmPassword').value;

    if (password.length < 8) {
      message(
        'recoveryMsg',
        'Password must contain at least 8 characters.',
        'error'
      );
      return;
    }

    if (password !== confirmPassword) {
      message(
        'recoveryMsg',
        'Both passwords do not match.',
        'error'
      );
      return;
    }

    if (!recoveryToken) {
      message(
        'recoveryMsg',
        'Recovery session expired. Request a new recovery email.',
        'error'
      );
      return;
    }

    const button = recoveryForm.querySelector(
      'button[type="submit"]'
    );

    busy = true;
    setBusy(button, true, 'Updating password...');

    try {
      await apiRequest(
        'update-password',
        'POST',
        { password },
        recoveryToken
      );

      recoveryToken = '';

      recoveryForm.reset();

      history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );

      showLogin(
        'Password updated successfully. Please sign in.',
        'success'
      );

    } catch (error) {
      message('recoveryMsg', error.message, 'error');

    } finally {
      busy = false;
      setBusy(button, false);
    }
  });

  // -----------------------------------------------------
  // LOGOUT
  // -----------------------------------------------------

  $('logoutBtn').addEventListener('click', () => {
    accessToken = '';
    mappings = [];

    $('password').value = '';

    mappingRows.replaceChildren();

    showLogin(
      'You have been signed out successfully.',
      'success'
    );
  });

  // -----------------------------------------------------
  // MAPPING FORM
  // -----------------------------------------------------

  function clearMappingForm() {
    mappingForm.reset();

    $('mappingId').value = '';
    $('formTitle').textContent = '＋ Add tracking mapping';

    message('formMsg', '');
  }

  $('clearBtn').addEventListener(
    'click',
    clearMappingForm
  );

  mappingForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (busy) return;

    const payload = {
      bill_no: $('bill').value.trim(),
      carrier: $('carrier').value.trim(),
      awb: $('awb').value.trim()
    };

    const id = $('mappingId').value.trim();

    if (id) payload.id = id;

    if (!payload.bill_no || !payload.carrier || !payload.awb) {
      message(
        'formMsg',
        'Bill Number, Courier Partner and AWB Number are required.',
        'error'
      );
      return;
    }

    const button = mappingForm.querySelector(
      'button[type="submit"]'
    );

    busy = true;
    setBusy(button, true, 'Saving mapping...');

    message('formMsg', 'Saving mapping securely...');

    try {
      await apiRequest(
        'admin-save-mapping',
        'POST',
        payload
      );

      clearMappingForm();

      message(
        'formMsg',
        'Mapping saved successfully.',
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

  // -----------------------------------------------------
  // LOAD MAPPINGS FROM SUPABASE
  // -----------------------------------------------------

  async function loadMappings() {
    mappingRows.innerHTML =
      '<tr><td colspan="4">Loading saved mappings...</td></tr>';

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
      mappingRows.replaceChildren();

      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 4;
      cell.textContent = error.message;

      row.appendChild(cell);
      mappingRows.appendChild(row);

      if (
        /session is invalid|sign in again|not authorized/i
          .test(error.message)
      ) {
        accessToken = '';
        showLogin(
          error.message + ' Please sign in again.',
          'error'
        );
      }
    }
  }

  $('refreshBtn').addEventListener(
    'click',
    loadMappings
  );

  // -----------------------------------------------------
  // SAFE TABLE HELPERS
  // -----------------------------------------------------

  function makeCell(value) {
    const cell = document.createElement('td');
    cell.textContent = value || '—';
    return cell;
  }

  function makeActionButton(label, className, callback) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = className;
    button.textContent = label;

    button.addEventListener('click', callback);

    return button;
  }

  // -----------------------------------------------------
  // DISPLAY MAPPINGS
  // -----------------------------------------------------

  function renderMappings() {
    const search = $('mappingSearch')
      .value.trim().toLowerCase();

    const filtered = mappings.filter(item => {
      return [
        item.bill_no,
        item.carrier,
        item.awb
      ].some(value =>
        String(value || '').toLowerCase().includes(search)
      );
    });

    $('totalCount').textContent = String(mappings.length);

    mappingRows.replaceChildren();

    if (!filtered.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 4;

      cell.textContent = search
        ? 'No matching mappings found.'
        : 'No mappings saved yet. Add your first mapping.';

      row.appendChild(cell);
      mappingRows.appendChild(row);

      return;
    }

    filtered.forEach(item => {
      const row = document.createElement('tr');

      row.appendChild(makeCell(item.bill_no));
      row.appendChild(makeCell(item.carrier));
      row.appendChild(makeCell(item.awb));

      const actions = document.createElement('td');
      actions.className = 'table-actions';

      // EDIT
      const editButton = makeActionButton(
        'Edit',
        'text-btn',
        () => {
          $('mappingId').value = item.id || '';
          $('bill').value = item.bill_no || '';
          $('carrier').value = item.carrier || '';
          $('awb').value = item.awb || '';

          $('formTitle').textContent =
            'Edit tracking mapping';

          message(
            'formMsg',
            'Editing bill number ' + item.bill_no
          );

          $('bill').focus();

          window.scrollTo({
            top: 0,
            behavior: 'smooth'
          });
        }
      );

      // DELETE
      const deleteButton = makeActionButton(
        'Delete',
        'text-btn danger',
        async () => {
          if (!item.id) {
            alert('Mapping ID is missing.');
            return;
          }

          const confirmed = window.confirm(
            'Delete mapping for bill number ' +
            item.bill_no + '?'
          );

          if (!confirmed) return;

          deleteButton.disabled = true;

          try {
            await apiRequest(
              'admin-delete-mapping',
              'POST',
              { id: item.id }
            );

            if ($('mappingId').value === item.id) {
              clearMappingForm();
            }

            await loadMappings();

            message(
              'formMsg',
              'Mapping deleted successfully.',
              'success'
            );

          } catch (error) {
            alert(
              'Could not delete mapping: ' +
              error.message
            );

            deleteButton.disabled = false;
          }
        }
      );

      actions.append(editButton, deleteButton);

      row.appendChild(actions);

      mappingRows.appendChild(row);
    });
  }

  $('mappingSearch').addEventListener(
    'input',
    renderMappings
  );

  // -----------------------------------------------------
  // START ADMIN PANEL
  // -----------------------------------------------------

  if (!detectRecoveryLink()) {
    showLogin();
  }

})();
