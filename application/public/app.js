(function () {
  'use strict';

  const TOKEN_STORAGE_KEY = 'itsd_jwt_token';

  const STATUS_LABELS = {
    open: 'Ouvert',
    in_progress: 'En cours',
    resolved: 'Résolu',
    closed: 'Fermé',
  };

  const PRIORITY_LABELS = {
    low: 'Basse',
    medium: 'Moyenne',
    high: 'Haute',
    critical: 'Critique',
  };

  const state = {
    token: sessionStorage.getItem(TOKEN_STORAGE_KEY) || '',
    user: null,
    tickets: [],
  };

  const els = {
    loginView: document.getElementById('login-view'),
    appView: document.getElementById('app-view'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginSubmit: document.getElementById('login-submit'),
    userName: document.getElementById('user-name'),
    userRole: document.getElementById('user-role'),
    logoutBtn: document.getElementById('logout-btn'),
    statTotal: document.getElementById('stat-total'),
    statOpen: document.getElementById('stat-open'),
    statProgress: document.getElementById('stat-progress'),
    statDone: document.getElementById('stat-done'),
    ticketForm: document.getElementById('ticket-form'),
    ticketTitle: document.getElementById('ticket-title'),
    ticketDescription: document.getElementById('ticket-description'),
    ticketFormFeedback: document.getElementById('ticket-form-feedback'),
    ticketSubmit: document.getElementById('ticket-submit'),
    ticketsScope: document.getElementById('tickets-scope'),
    filterStatus: document.getElementById('filter-status'),
    filterPriority: document.getElementById('filter-priority'),
    refreshBtn: document.getElementById('refresh-btn'),
    ticketsFeedback: document.getElementById('tickets-feedback'),
    ticketsList: document.getElementById('tickets-list'),
  };

  function showAlert(el, message, type) {
    el.textContent = message;
    el.className = `alert alert-${type}`;
  }

  function hideAlert(el) {
    el.textContent = '';
    el.className = 'alert hidden';
  }

  function setSession(token, user) {
    state.token = token;
    state.user = user;
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }

  function clearSession() {
    setSession('', null);
    state.tickets = [];
    els.loginForm.reset();
    els.ticketForm.reset();
    hideAlert(els.loginError);
    hideAlert(els.ticketFormFeedback);
    hideAlert(els.ticketsFeedback);
    els.appView.classList.add('hidden');
    els.loginView.classList.remove('hidden');
  }

  async function apiRequest(url, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const response = await fetch(url, Object.assign({}, options, { headers }));
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && url !== '/login') {
      clearSession();
      showAlert(els.loginError, 'Votre session a expiré. Veuillez vous reconnecter.', 'error');
      throw new Error('Unauthorized');
    }

    if (!response.ok) {
      throw new Error(data.error || 'Une erreur est survenue.');
    }

    return data;
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  function renderHeader() {
    els.userName.textContent = state.user.fullName || state.user.email;
    const isAdmin = state.user.role === 'admin';
    els.userRole.textContent = isAdmin ? 'Administrateur' : 'Utilisateur';
    els.userRole.className = isAdmin ? 'role-badge role-admin' : 'role-badge';
    els.ticketsScope.textContent = isAdmin
      ? 'Vue administrateur : tous les tickets et gestion des statuts/priorités.'
      : 'Vos tickets d’incidents déclarés.';
  }

  function renderStats(tickets) {
    els.statTotal.textContent = String(tickets.length);
    els.statOpen.textContent = String(tickets.filter((t) => t.status === 'open').length);
    els.statProgress.textContent = String(tickets.filter((t) => t.status === 'in_progress').length);
    els.statDone.textContent = String(
      tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length
    );
  }

  function createBadge(text, className) {
    const span = document.createElement('span');
    span.className = `badge ${className}`;
    span.textContent = text;
    return span;
  }

  function createSelectControl(labelText, selectId, optionsMap, currentValue, onChange) {
    const wrapper = document.createElement('div');
    wrapper.className = 'control-group';

    const label = document.createElement('label');
    label.setAttribute('for', selectId);
    label.textContent = labelText;

    const select = document.createElement('select');
    select.id = selectId;
    select.className = 'select-input';

    Object.entries(optionsMap).forEach(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      if (value === currentValue) {
        option.selected = true;
      }
      select.appendChild(option);
    });

    select.addEventListener('change', () => onChange(select));
    wrapper.appendChild(label);
    wrapper.appendChild(select);
    return wrapper;
  }

  function renderTickets() {
    const container = els.ticketsList;
    container.replaceChildren();

    renderStats(state.tickets);

    if (state.tickets.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Aucun ticket ne correspond aux critères sélectionnés.';
      container.appendChild(empty);
      return;
    }

    const isAdmin = state.user && state.user.role === 'admin';

    state.tickets.forEach((ticket) => {
      const card = document.createElement('article');
      card.className = 'ticket-card';

      const top = document.createElement('div');
      top.className = 'ticket-top';

      const heading = document.createElement('div');
      heading.className = 'ticket-heading';

      const idEl = document.createElement('span');
      idEl.className = 'ticket-id';
      idEl.textContent = `#${ticket.id}`;

      const titleEl = document.createElement('h3');
      titleEl.className = 'ticket-title';
      titleEl.textContent = ticket.title;

      heading.appendChild(idEl);
      heading.appendChild(titleEl);

      const badges = document.createElement('div');
      badges.className = 'ticket-badges';
      badges.appendChild(
        createBadge(PRIORITY_LABELS[ticket.priority] || ticket.priority, `priority-${ticket.priority}`)
      );
      badges.appendChild(
        createBadge(STATUS_LABELS[ticket.status] || ticket.status, `status-${ticket.status}`)
      );

      top.appendChild(heading);
      top.appendChild(badges);

      const desc = document.createElement('p');
      desc.className = 'ticket-description';
      desc.textContent = ticket.description;

      const footer = document.createElement('div');
      footer.className = 'ticket-footer';

      const meta = document.createElement('div');
      meta.className = 'ticket-meta';

      if (isAdmin) {
        const author = document.createElement('span');
        author.textContent = `Auteur : ${ticket.authorName || ticket.authorEmail}`;
        meta.appendChild(author);
      }

      const created = document.createElement('span');
      created.textContent = `Créé le ${formatDate(ticket.createdAt)}`;
      meta.appendChild(created);
      footer.appendChild(meta);

      if (isAdmin) {
        const controls = document.createElement('div');
        controls.className = 'admin-controls';

        controls.appendChild(
          createSelectControl(
            'Statut',
            `status-ticket-${ticket.id}`,
            STATUS_LABELS,
            ticket.status,
            (select) => handleTicketUpdate(ticket.id, { status: select.value }, select, ticket.status)
          )
        );

        controls.appendChild(
          createSelectControl(
            'Priorité',
            `priority-ticket-${ticket.id}`,
            PRIORITY_LABELS,
            ticket.priority,
            (select) =>
              handleTicketUpdate(ticket.id, { priority: select.value }, select, ticket.priority)
          )
        );

        footer.appendChild(controls);
      }

      card.appendChild(top);
      card.appendChild(desc);
      card.appendChild(footer);
      container.appendChild(card);
    });
  }

  async function loadTickets() {
    hideAlert(els.ticketsFeedback);

    const params = new URLSearchParams();
    if (els.filterStatus.value) params.set('status', els.filterStatus.value);
    if (els.filterPriority.value) params.set('priority', els.filterPriority.value);

    const query = params.toString() ? `?${params.toString()}` : '';

    try {
      const data = await apiRequest(`/api/tickets${query}`);
      state.tickets = data.tickets || [];
      renderTickets();
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showAlert(els.ticketsFeedback, err.message, 'error');
      }
    }
  }

  async function handleTicketUpdate(ticketId, updates, selectEl, previousValue) {
    hideAlert(els.ticketsFeedback);
    selectEl.disabled = true;

    try {
      const data = await apiRequest(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });

      const idx = state.tickets.findIndex((t) => t.id === ticketId);
      if (idx !== -1) {
        state.tickets[idx] = data.ticket;
      }
      renderTickets();
      showAlert(els.ticketsFeedback, `Ticket #${ticketId} mis à jour.`, 'success');
    } catch (err) {
      selectEl.value = previousValue;
      if (err.message !== 'Unauthorized') {
        showAlert(els.ticketsFeedback, err.message, 'error');
      }
    } finally {
      selectEl.disabled = false;
    }
  }

  async function enterDashboard() {
    renderHeader();
    els.loginView.classList.add('hidden');
    els.appView.classList.remove('hidden');
    await loadTickets();
  }

  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(els.loginError);
    els.loginSubmit.disabled = true;

    try {
      const data = await apiRequest('/login', {
        method: 'POST',
        body: JSON.stringify({
          email: els.loginEmail.value.trim(),
          password: els.loginPassword.value,
        }),
      });

      setSession(data.token, data.user);
      await enterDashboard();
    } catch (err) {
      showAlert(els.loginError, err.message, 'error');
    } finally {
      els.loginSubmit.disabled = false;
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    try {
      if (state.token) {
        await apiRequest('/logout', { method: 'POST' });
      }
    } catch (_err) {
      // Clear local session even if server call fails
    } finally {
      clearSession();
    }
  });

  els.ticketForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(els.ticketFormFeedback);
    els.ticketSubmit.disabled = true;

    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          title: els.ticketTitle.value.trim(),
          description: els.ticketDescription.value.trim(),
        }),
      });

      els.ticketForm.reset();
      showAlert(els.ticketFormFeedback, 'Ticket d’incident créé avec succès.', 'success');
      await loadTickets();
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showAlert(els.ticketFormFeedback, err.message, 'error');
      }
    } finally {
      els.ticketSubmit.disabled = false;
    }
  });

  els.filterStatus.addEventListener('change', loadTickets);
  els.filterPriority.addEventListener('change', loadTickets);
  els.refreshBtn.addEventListener('click', loadTickets);

  async function bootstrap() {
    if (!state.token) {
      return;
    }

    try {
      const data = await apiRequest('/api/auth/me');
      state.user = data.user;
      await enterDashboard();
    } catch (_err) {
      clearSession();
    }
  }

  bootstrap();
})();
