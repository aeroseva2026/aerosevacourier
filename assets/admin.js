
/* Aero Seva International Courier & Cargo
 * Complete Admin JS
 * Compatible with the supplied admin/index.html
 * and netlify/functions/api.js
 */

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const API_URL = '/.netlify/functions/api';

  let session = null;
  let shipments = [];
  let busy = false;

  const requiredIds = [
    'authArea', 'dashboard', 'loginPanel', 'signupPanel',
    'forgotPanel', 'recoveryPanel',
    'loginForm', 'signupForm', 'forgotForm', 'recoveryForm',
    'email', 'password', 'signupEmail', 'signupPassword',
    'forgotEmail', 'newPassword', 'confirmPassword',
    'loginMsg', 'signupMsg', 'forgotMsg', 'recoveryMsg',
    'logoutBtn', 'shipmentForm', 'shipmentId', 'bill',
    'customer', 'destination', 'carrier', 'awb', 'status',
    'mode', 'location', 'message', 'formTitle', 'formMsg',
    'clearBtn', 'eventForm', 'eventShipment', 'eventStatus',
    'eventLocation', 'eventMessage', 'eventMsg', 'refreshBtn',
    'shipmentSearch', 'shipmentRows', 'totalCount',
    'transitCount', 'deliveredCount'
  ];

  const missing = requiredIds.filter((id) => !$(id));

  if (missing.length) {
    console.error(
      'Aero Seva Admin: missing HTML elements:',
      missing.join(', ')
    );

    const area = $('authArea');

    if (area) {
      const error = document.createElement('p');
      error.className = 'form-message error';
      error.textContent =
        'Admin page setup error. Missing elements: ' +
        missing.join(', ');

      area.prepend(error);
    }

    return;
  }

  // Show / hide elements correctly with both hidden attribute
  // and the CSS .hidden class.
  function setVisible(id, visible) {
    const el = $(id);

    if (!el) return;

    el.hidden = !visible;
    el.classList.toggle('hidden', !visible);
  }

  function setMessage(id, text, kind = '') {
    const el = $(id);

    if (!el) return;

    el.textContent = text || '';
    el.className =
      'form-message' + (kind ? ' ' + kind : '');
  }

  function showPanel(panelId, text = '', kind = '') {
    setVisible('authArea', true);
    setVisible('dashboard', false);

    [
      'loginPanel',
      'signupPanel',
      'forgotPanel',
      'recoveryPanel'
    ].forEach((id) => {
      setVisible(id, id === panelId);
    });

    const messageId = {
      loginPanel: 'loginMsg',
      signupPanel: 'signupMsg',
      forgotPanel: 'forgotMsg',
      recoveryPanel: 'recoveryMsg'
    }[panelId];

    if (messageId) {
      setMessage(messageId, text, kind);
    }
  }

  function showDashboard() {
    setVisible('authArea', false);
    setVisible('dashboard', true);
  }

  function setButtonBusy(button, state, label) {
    if (!button) return;

    if (state) {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent;
      }

      button.disabled = true;

      if (label) {
        button.textContent = label;
      }
    } else {
      button.disabled = false;

      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
      }

      delete button.dataset.originalText;
    }
  }

  // Common API request.
  async function request(
    action,
    method = 'GET',
    body = undefined,
    token = ''
  ) {
    const headers = {
      Accept: 'application/json'
    };

    if (body !== undefined) {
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
          body: body === undefined
            ? undefined
            : JSON.stringify(body),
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
        response.status + ').'
      );
    }

    if (!response.ok || data.ok === false) {
      throw new Error(
        data.message ||
        data.error ||
        ('Request failed (HTTP ' + response.status + ').')
      );
    }

    return data;
  }

  function adminRequest(action, method = 'GET', body = undefined) {
    if (!session || !session.access_token) {
      throw new Error(
        'Admin session nahi mili. Dobara login karein.'
      );
    }

    return request(
      action,
      method,
      body,
      session.access_token
    );
  }

  // Navigation between login panels.
  document.querySelectorAll('[data-show]').forEach((button) => {
    button.addEventListener('click', () => {
      const target = button.getAttribute('data-show');

      if ([
        'loginPanel',
        'signupPanel',
        'forgotPanel'
      ].includes(target)) {
        showPanel(target);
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
      setMessage(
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

    setButtonBusy(button, true, 'Signing in...');

    setMessage(
      'loginMsg',
      'Secure login ho raha hai...'
    );

    try {
      const result = await request(
        'login',
        'POST',
        { email, password }
      );

      if (
        !result.session ||
        !result.session.access_token
      ) {
        throw new Error(
          'Login response mein access token nahi mila. API configuration check karni hogi.'
        );
      }

      session = result.session;

      $('password').value = '';

      showDashboard();

      await loadShipments();

    } catch (error) {
      session = null;

      showPanel(
        'loginPanel',
        error.message || 'Login nahi ho paaya.',
        'error'
      );

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // CREATE ADMIN ACCOUNT
  $('signupForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('signupEmail').value.trim().toLowerCase();
    const password = $('signupPassword').value;

    if (password.length < 8) {
      setMessage(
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

    setButtonBusy(button, true, 'Creating account...');

    setMessage(
      'signupMsg',
      'Account request submit ho rahi hai...'
    );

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

      setMessage(
        'signupMsg',
        result.message ||
          'Account request submit ho gayi. Email inbox aur spam check karein.',
        'success'
      );

    } catch (error) {
      setMessage('signupMsg', error.message, 'error');

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // FORGOT PASSWORD
  $('forgotForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const email = $('forgotEmail').value.trim().toLowerCase();

    if (!email) {
      setMessage(
        'forgotMsg',
        'Apni registered admin email ID bharein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('forgotForm').querySelector(
      'button[type="submit"]'
    );

    setButtonBusy(button, true, 'Sending link...');

    setMessage(
      'forgotMsg',
      'Recovery email bheji ja rahi hai...'
    );

    try {
      const result = await request(
        'forgot-password',
        'POST',
        {
          email,
          redirectTo: window.location.origin + '/admin/'
        }
      );

      setMessage(
        'forgotMsg',
        result.message ||
          'Recovery link email par bheja gaya hai, inbox/spam check karein.',
        'success'
      );

    } catch (error) {
      setMessage('forgotMsg', error.message, 'error');

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // PASSWORD RECOVERY
  $('recoveryForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const password = $('newPassword').value;
    const confirmPassword = $('confirmPassword').value;

    if (password.length < 8) {
      setMessage(
        'recoveryMsg',
        'Password kam se kam 8 characters ka hona chahiye.',
        'error'
      );
      return;
    }

    if (password !== confirmPassword) {
      setMessage(
        'recoveryMsg',
        'Dono password ek jaise nahi hain.',
        'error'
      );
      return;
    }

    if (!session || !session.access_token) {
      setMessage(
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

    setButtonBusy(button, true, 'Updating password...');

    setMessage(
      'recoveryMsg',
      'Password update ho raha hai...'
    );

    try {
      await request(
        'update-password',
        'POST',
        { password },
        session.access_token
      );

      session = null;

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
      setMessage('recoveryMsg', error.message, 'error');

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // LOGOUT
  $('logoutBtn').addEventListener('click', () => {
    session = null;
    shipments = [];

    $('loginForm').reset();
    $('shipmentRows').replaceChildren();

    showPanel(
      'loginPanel',
      'You have been signed out.',
      'success'
    );
  });

  // RESET SHIPMENT FORM
  function clearShipmentForm() {
    $('shipmentForm').reset();

    $('shipmentId').value = '';

    $('formTitle').textContent = '＋ Add new shipment';

    setMessage('formMsg', '');
  }

  $('clearBtn').addEventListener(
    'click',
    clearShipmentForm
  );

  // SAVE OR UPDATE SHIPMENT
  $('shipmentForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const body = {
      id: $('shipmentId').value || undefined,
      bill_no: $('bill').value.trim(),
      customer: $('customer').value.trim(),
      destination: $('destination').value.trim(),
      carrier: $('carrier').value.trim(),
      awb: $('awb').value.trim(),
      status: $('status').value,
      mode: $('mode').value,
      location: $('location').value.trim(),
      message: $('message').value.trim()
    };

    if (!body.bill_no) {
      setMessage(
        'formMsg',
        'Aero Seva Bill Number zaroor bharein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('shipmentForm').querySelector(
      'button[type="submit"]'
    );

    setButtonBusy(button, true, 'Saving...');

    setMessage(
      'formMsg',
      'Shipment save ho raha hai...'
    );

    try {
      await adminRequest(
        'admin-save',
        'POST',
        body
      );

      clearShipmentForm();

      setMessage(
        'formMsg',
        'Shipment successfully save ho gaya.',
        'success'
      );

      await loadShipments();

    } catch (error) {
      setMessage('formMsg', error.message, 'error');

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // PUBLISH TRACKING EVENT
  $('eventForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (busy) return;

    const body = {
      shipment_id: $('eventShipment').value,
      status: $('eventStatus').value,
      location: $('eventLocation').value.trim(),
      message: $('eventMessage').value.trim()
    };

    if (!body.shipment_id) {
      setMessage(
        'eventMsg',
        'Pehle shipment select karein.',
        'error'
      );
      return;
    }

    busy = true;

    const button = $('eventForm').querySelector(
      'button[type="submit"]'
    );

    setButtonBusy(button, true, 'Publishing...');

    setMessage(
      'eventMsg',
      'Tracking update publish ho raha hai...'
    );

    try {
      await adminRequest(
        'admin-event',
        'POST',
        body
      );

      $('eventForm').reset();

      setMessage(
        'eventMsg',
        'Tracking update publish ho gaya.',
        'success'
      );

      await loadShipments();

    } catch (error) {
      setMessage('eventMsg', error.message, 'error');

    } finally {
      busy = false;
      setButtonBusy(button, false);
    }
  });

  // LOAD SHIPMENTS
  async function loadShipments() {
    if (!session || !session.access_token) return;

    const tbody = $('shipmentRows');

    const row = document.createElement('tr');
    const cell = document.createElement('td');

    cell.colSpan = 6;
    cell.textContent = 'Loading shipments...';

    row.appendChild(cell);

    tbody.replaceChildren(row);

    try {
      const result = await adminRequest(
        'admin-list',
        'GET'
      );

      shipments = Array.isArray(result.shipments)
        ? result.shipments
        : [];

      renderShipments();

    } catch (error) {
      shipments = [];

      renderTableMessage(
        error.message || 'Shipments load nahi ho paaye.'
      );

      if (
        /session|sign in|authorized/i.test(
          error.message || ''
        )
      ) {
        session = null;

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

    cell.colSpan = 6;
    cell.textContent = text;

    row.appendChild(cell);

    $('shipmentRows').replaceChildren(row);

    $('totalCount').textContent = '0';
    $('transitCount').textContent = '0';
    $('deliveredCount').textContent = '0';
  }

  function addCell(row, value) {
    const cell = document.createElement('td');

    cell.textContent =
      value == null || value === ''
        ? '—'
        : String(value);

    row.appendChild(cell);

    return cell;
  }

  // RENDER SHIPMENTS
  function renderShipments() {
    const search = $('shipmentSearch')
      .value.trim().toLowerCase();

    const filtered = shipments.filter((shipment) => {
      return [
        shipment.bill_no,
        shipment.customer,
        shipment.destination,
        shipment.carrier,
        shipment.awb,
        shipment.status,
        shipment.mode
      ].some((value) =>
        String(value || '').toLowerCase().includes(search)
      );
    });

    $('totalCount').textContent =
      String(shipments.length);

    $('transitCount').textContent =
      String(shipments.filter((s) => [
        'In Transit',
        'Picked Up',
        'Out for Delivery',
        'Arrived at Destination'
      ].includes(s.status)).length);

    $('deliveredCount').textContent =
      String(shipments.filter(
        (s) => s.status === 'Delivered'
      ).length);

    const fragment = document.createDocumentFragment();

    if (!filtered.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 6;

      cell.textContent = search
        ? 'No matching shipments.'
        : 'No shipments added yet. Add your first shipment above.';

      row.appendChild(cell);
      fragment.appendChild(row);

    } else {
      filtered.forEach((shipment) => {
        const row = document.createElement('tr');

        const billCell = document.createElement('td');
        const billBold = document.createElement('b');

        billBold.textContent = shipment.bill_no || '—';

        billCell.appendChild(billBold);
        row.appendChild(billCell);

        const customerCell = document.createElement('td');

        customerCell.appendChild(
          document.createTextNode(shipment.customer || '—')
        );

        const destination = document.createElement('span');
        destination.className = 'muted-cell';
        destination.textContent = shipment.destination || '';

        customerCell.appendChild(
          document.createElement('br')
        );

        customerCell.appendChild(destination);
        row.appendChild(customerCell);

        const carrierCell = document.createElement('td');

        carrierCell.appendChild(
          document.createTextNode(shipment.carrier || '—')
        );

        const awb = document.createElement('span');
        awb.className = 'muted-cell';
        awb.textContent = shipment.awb || 'AWB pending';

        carrierCell.appendChild(
          document.createElement('br')
        );

        carrierCell.appendChild(awb);
        row.appendChild(carrierCell);

        const statusCell = document.createElement('td');
        const tag = document.createElement('span');

        tag.className = 'status-tag';
        tag.textContent = shipment.status || '—';

        statusCell.appendChild(tag);
        row.appendChild(statusCell);

        addCell(row, shipment.mode || '—');

        const actions = document.createElement('td');
        actions.className = 'actions-cell';

        const editButton = document.createElement('button');

        editButton.type = 'button';
        editButton.textContent = 'Edit';

        editButton.addEventListener('click', () => {
          editShipment(shipment.id);
        });

        const deleteButton = document.createElement('button');

        deleteButton.type = 'button';
        deleteButton.textContent = 'Delete';

        deleteButton.addEventListener('click', () => {
          deleteShipment(shipment.id);
        });

        actions.append(editButton, deleteButton);
        row.appendChild(actions);

        fragment.appendChild(row);
      });
    }

    $('shipmentRows').replaceChildren(fragment);

    const options = [
      new Option('Select bill number', '')
    ];

    shipments.forEach((shipment) => {
      options.push(
        new Option(
          (shipment.bill_no || 'No bill') +
          ' — ' +
          (shipment.customer || shipment.destination || 'Shipment'),
          shipment.id
        )
      );
    });

    $('eventShipment').replaceChildren(...options);
  }

  // EDIT SHIPMENT
  function editShipment(id) {
    const shipment = shipments.find(
      (item) => String(item.id) === String(id)
    );

    if (!shipment) return;

    $('shipmentId').value = shipment.id || '';
    $('bill').value = shipment.bill_no || '';
    $('customer').value = shipment.customer || '';
    $('destination').value = shipment.destination || '';
    $('carrier').value = shipment.carrier || '';
    $('awb').value = shipment.awb || '';
    $('status').value = shipment.status || 'Booked';
    $('mode').value = shipment.mode || 'manual';
    $('location').value = shipment.location || '';
    $('message').value = '';

    $('formTitle').textContent = 'Edit shipment';

    setMessage(
      'formMsg',
      'Editing ' + (shipment.bill_no || 'shipment')
    );

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  // DELETE SHIPMENT
  async function deleteShipment(id) {
    const shipment = shipments.find(
      (item) => String(item.id) === String(id)
    );

    if (!shipment) return;

    if (!window.confirm(
      'Delete bill ' + shipment.bill_no +
      ' and its complete tracking history?'
    )) {
      return;
    }

    try {
      await adminRequest(
        'admin-delete',
        'POST',
        { id }
      );

      if ($('shipmentId').value === String(id)) {
        clearShipmentForm();
      }

      await loadShipments();

    } catch (error) {
      window.alert('Delete nahi hua: ' + error.message);
    }
  }

  // REFRESH AND SEARCH
  $('refreshBtn').addEventListener(
    'click',
    loadShipments
  );

  $('shipmentSearch').addEventListener(
    'input',
    renderShipments
  );

  // SUPABASE PASSWORD RECOVERY LINK
  function readRecoverySession() {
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

    const token = hash.get('access_token');

    if (
      token &&
      hash.get('type') === 'recovery'
    ) {
      session = {
        access_token: token
      };

      window.history.replaceState(
        null,
        '',
        window.location.pathname + '?mode=recovery'
      );

      showPanel(
        'recoveryPanel',
        'Recovery link verified. Ab naya password set karein.'
      );

      return true;
    }

    return false;
  }

  // INITIAL PAGE
  const mode = new URLSearchParams(
    window.location.search
  ).get('mode');

  if (!readRecoverySession()) {
    if (mode === 'recovery') {
      showPanel(
        'recoveryPanel',
        'Recovery link detected. Agar link valid hai to naya password set karein.'
      );
    } else {
      showPanel('loginPanel');
    }
  }

})();
