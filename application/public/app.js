(function () {
  'use strict';

  const TOKEN_STORAGE_KEY = 'itsd_jwt_token';

  const ROLE_LABELS = {
    admin: 'Administrateur',
    technician: 'Technicien',
    user: 'Utilisateur',
  };

  const STATUS_LABELS = {
    open: 'Ouvert',
    assigned: 'Assigné',
    in_progress: 'En cours',
    pending: 'En attente',
    resolved: 'Résolu',
    closed: 'Fermé',
  };

  const STATUS_COLORS = {
    open: '#2563eb',
    assigned: '#6366f1',
    in_progress: '#d97706',
    pending: '#a16207',
    resolved: '#059669',
    closed: '#a1a1aa',
  };

  const PRIORITY_LABELS = {
    critical: 'Critique',
    high: 'Haute',
    medium: 'Moyenne',
    low: 'Basse',
  };

  const PRIORITY_COLORS = {
    critical: '#dc2626',
    high: '#d97706',
    medium: '#52525b',
    low: '#a1a1aa',
  };

  const CATEGORY_LABELS = {
    network: 'Réseau',
    software: 'Logiciel',
    hardware: 'Matériel',
    access: 'Accès',
    other: 'Autre',
  };

  const CATEGORY_COLORS = {
    network: '#18181b',
    software: '#3f3f46',
    hardware: '#52525b',
    access: '#71717a',
    other: '#a1a1aa',
  };

  const RESOLUTION_LABELS = {
    none: 'Aucune',
    pending_validation: 'En attente de validation',
    approved: 'Validée',
    rejected: 'Refusée',
  };

  const ACTIVITY_LABELS = {
    ticket_created: 'Création ticket',
    ticket_updated: 'Mise à jour',
    ticket_assigned: 'Assignation',
    ticket_commented: 'Commentaire',
    ticket_deleted: 'Suppression',
    resolution_submitted: 'Résolution soumise',
    resolution_approved: 'Résolution validée',
    resolution_rejected: 'Résolution refusée',
    user_created: 'Nouvel utilisateur',
    user_updated: 'Compte modifié',
  };

  const PAGE_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Vue d’ensemble' },
    tickets: { title: 'Tickets', subtitle: 'File globale' },
    'my-tickets': { title: 'My Tickets', subtitle: 'Mon périmètre' },
    'ticket-detail': { title: 'Ticket', subtitle: 'Détail et workflow' },
    users: { title: 'Utilisateurs', subtitle: 'Gestion des comptes et rôles' },
    'system-status': { title: 'System Status', subtitle: 'Télémétrie temps réel' },
    'activity-logs': { title: 'Activity Logs', subtitle: 'Audit administratif' },
    profile: { title: 'Mon profil', subtitle: 'Informations et sécurité' },
  };

  const state = {
    token: sessionStorage.getItem(TOKEN_STORAGE_KEY) || '',
    user: null,
    assignees: [],
    currentView: 'dashboard',
    previousListView: 'my-tickets',
    currentTicket: null,
    editingTicketId: null,
    autoRefreshTimer: null,
    searchTimer: null,
    userSearchTimer: null,
  };

  const els = {
    loginView: document.getElementById('login-view'),
    appView: document.getElementById('app-view'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginSubmit: document.getElementById('login-submit'),

    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebar-backdrop'),
    sidebarOpenBtn: document.getElementById('sidebar-open-btn'),
    sidebarCloseBtn: document.getElementById('sidebar-close-btn'),
    navTicketsBadge: document.getElementById('nav-tickets-badge'),
    navMyTicketsLabel: document.getElementById('nav-my-tickets-label'),
    openProfileBtn: document.getElementById('open-profile-btn'),
    userAvatar: document.getElementById('user-avatar'),
    userName: document.getElementById('user-name'),
    userRole: document.getElementById('user-role'),
    logoutBtn: document.getElementById('logout-btn'),

    pageTitle: document.getElementById('page-title'),
    pageSubtitle: document.getElementById('page-subtitle'),
    openCreateModalBtn: document.getElementById('open-create-modal-btn'),

    notifToggleBtn: document.getElementById('notif-toggle-btn'),
    notifBadge: document.getElementById('notif-badge'),
    notifPopover: document.getElementById('notif-popover'),
    notifReadAllBtn: document.getElementById('notif-read-all-btn'),
    notifList: document.getElementById('notif-list'),

    viewDashboard: document.getElementById('view-dashboard'),
    viewTickets: document.getElementById('view-tickets'),
    viewTicketDetail: document.getElementById('view-ticket-detail'),
    viewUsers: document.getElementById('view-users'),
    viewSystemStatus: document.getElementById('view-system-status'),
    viewActivityLogs: document.getElementById('view-activity-logs'),
    viewProfile: document.getElementById('view-profile'),

    dashboardError: document.getElementById('dashboard-error'),
    dashboardRefreshBtn: document.getElementById('dashboard-refresh-btn'),
    kpiGrid: document.getElementById('kpi-grid'),
    dashboardPendingPanel: document.getElementById('dashboard-pending-panel'),
    dashboardPendingCount: document.getElementById('dashboard-pending-count'),
    dashboardPendingBody: document.getElementById('dashboard-pending-body'),
    chartStatus: document.getElementById('chart-status'),
    chartPriority: document.getElementById('chart-priority'),
    chartCategory: document.getElementById('chart-category'),
    dashboardRecentBody: document.getElementById('dashboard-recent-body'),

    ticketsSearch: document.getElementById('tickets-search'),
    filterStatus: document.getElementById('filter-status'),
    filterPriority: document.getElementById('filter-priority'),
    filterCategory: document.getElementById('filter-category'),
    filterAssignee: document.getElementById('filter-assignee'),
    filterSort: document.getElementById('filter-sort'),
    filtersResetBtn: document.getElementById('filters-reset-btn'),
    ticketsRefreshBtn: document.getElementById('tickets-refresh-btn'),
    ticketsError: document.getElementById('tickets-error'),
    ticketsTableBody: document.getElementById('tickets-table-body'),

    detailBackBtn: document.getElementById('detail-back-btn'),
    detailEditBtn: document.getElementById('detail-edit-btn'),
    detailDeleteBtn: document.getElementById('detail-delete-btn'),
    detailRefreshBtn: document.getElementById('detail-refresh-btn'),
    detailError: document.getElementById('detail-error'),
    detailLoading: document.getElementById('detail-loading'),
    detailContent: document.getElementById('detail-content'),
    detailId: document.getElementById('detail-id'),
    detailBadges: document.getElementById('detail-badges'),
    detailTitle: document.getElementById('detail-title'),
    detailMeta: document.getElementById('detail-meta'),
    detailAssetRow: document.getElementById('detail-asset-row'),
    detailDescription: document.getElementById('detail-description'),
    detailResolutionCard: document.getElementById('detail-resolution-card'),
    detailResolutionBadge: document.getElementById('detail-resolution-badge'),
    detailResolutionSummary: document.getElementById('detail-resolution-summary'),
    adminReviewBox: document.getElementById('admin-review-box'),
    reviewNoteInput: document.getElementById('review-note-input'),
    reviewApproveBtn: document.getElementById('review-approve-btn'),
    reviewRejectBtn: document.getElementById('review-reject-btn'),
    techWorkflowCard: document.getElementById('tech-workflow-card'),
    techStatusActions: document.getElementById('tech-status-actions'),
    resolutionSubmitForm: document.getElementById('resolution-submit-form'),
    resolutionNoteInput: document.getElementById('resolution-note-input'),
    resolutionError: document.getElementById('resolution-error'),
    resolutionSubmitBtn: document.getElementById('resolution-submit-btn'),
    detailCommentsCount: document.getElementById('detail-comments-count'),
    detailCommentsList: document.getElementById('detail-comments-list'),
    commentForm: document.getElementById('comment-form'),
    commentBody: document.getElementById('comment-body'),
    commentError: document.getElementById('comment-error'),
    commentSubmit: document.getElementById('comment-submit'),
    detailAdminForm: document.getElementById('detail-admin-form'),
    detailStatusSelect: document.getElementById('detail-status-select'),
    detailPrioritySelect: document.getElementById('detail-priority-select'),
    detailCategorySelect: document.getElementById('detail-category-select'),
    detailAssigneeSelect: document.getElementById('detail-assignee-select'),
    detailSaveBtn: document.getElementById('detail-save-btn'),
    detailReadonlyProps: document.getElementById('detail-readonly-props'),
    detailHistoryList: document.getElementById('detail-history-list'),

    usersSearch: document.getElementById('users-search'),
    usersFilterRole: document.getElementById('users-filter-role'),
    openUserModalBtn: document.getElementById('open-user-modal-btn'),
    usersError: document.getElementById('users-error'),
    usersTableBody: document.getElementById('users-table-body'),

    systemOverallBanner: document.getElementById('system-overall-banner'),
    systemBannerText: document.getElementById('system-banner-text'),
    systemAutorefresh: document.getElementById('system-autorefresh'),
    systemRefreshBtn: document.getElementById('system-refresh-btn'),
    systemError: document.getElementById('system-error'),
    sysVersion: document.getElementById('sys-version'),
    sysDeploymentId: document.getElementById('sys-deployment-id'),
    sysHostname: document.getElementById('sys-hostname'),
    sysEnvironment: document.getElementById('sys-environment'),
    sysUptime: document.getElementById('sys-uptime'),
    sysStartedAt: document.getElementById('sys-started-at'),
    sysRuntime: document.getElementById('sys-runtime'),
    sysPid: document.getElementById('sys-pid'),
    sysLastChecked: document.getElementById('sys-last-checked'),
    systemChecksBody: document.getElementById('system-checks-body'),

    activityFilterAction: document.getElementById('activity-filter-action'),
    activityRefreshBtn: document.getElementById('activity-refresh-btn'),
    activityError: document.getElementById('activity-error'),
    activityTableBody: document.getElementById('activity-table-body'),

    profileForm: document.getElementById('profile-form'),
    profileEmail: document.getElementById('profile-email'),
    profileRole: document.getElementById('profile-role'),
    profileName: document.getElementById('profile-name'),
    profileDepartment: document.getElementById('profile-department'),
    profilePhone: document.getElementById('profile-phone'),
    profileLocation: document.getElementById('profile-location'),
    profileError: document.getElementById('profile-error'),
    profileSaveBtn: document.getElementById('profile-save-btn'),
    passwordForm: document.getElementById('password-form'),
    passwordCurrent: document.getElementById('password-current'),
    passwordNew: document.getElementById('password-new'),
    passwordError: document.getElementById('password-error'),
    passwordSaveBtn: document.getElementById('password-save-btn'),

    createModal: document.getElementById('create-modal'),
    createModalTitle: document.getElementById('create-modal-title'),
    closeCreateModalBtn: document.getElementById('close-create-modal-btn'),
    cancelCreateModalBtn: document.getElementById('cancel-create-modal-btn'),
    ticketForm: document.getElementById('ticket-form'),
    ticketTitle: document.getElementById('ticket-title'),
    ticketCategory: document.getElementById('ticket-category'),
    ticketLocation: document.getElementById('ticket-location'),
    ticketEquipment: document.getElementById('ticket-equipment'),
    ticketDescription: document.getElementById('ticket-description'),
    ticketFormError: document.getElementById('ticket-form-error'),
    ticketSubmit: document.getElementById('ticket-submit'),

    userModal: document.getElementById('user-modal'),
    closeUserModalBtn: document.getElementById('close-user-modal-btn'),
    cancelUserModalBtn: document.getElementById('cancel-user-modal-btn'),
    createUserForm: document.getElementById('create-user-form'),
    newUserName: document.getElementById('new-user-name'),
    newUserEmail: document.getElementById('new-user-email'),
    newUserRole: document.getElementById('new-user-role'),
    newUserPassword: document.getElementById('new-user-password'),
    newUserDepartment: document.getElementById('new-user-department'),
    newUserLocation: document.getElementById('new-user-location'),
    createUserError: document.getElementById('create-user-error'),
    createUserSubmit: document.getElementById('create-user-submit'),

    toastContainer: document.getElementById('toast-container'),
  };

  function isAdmin() {
    return Boolean(state.user && state.user.role === 'admin');
  }

  function isTechnician() {
    return Boolean(state.user && state.user.role === 'technician');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3400);
  }

  function showError(el, message) {
    el.textContent = message;
    el.classList.remove('hidden');
  }

  function clearError(el) {
    el.textContent = '';
    el.classList.add('hidden');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  }

  function formatUptime(totalSeconds) {
    const secs = Math.max(0, Number(totalSeconds) || 0);
    const days = Math.floor(secs / 86400);
    const hours = Math.floor((secs % 86400) / 3600);
    const minutes = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const parts = [];
    if (days > 0) parts.push(`${days}j`);
    if (hours > 0 || days > 0) parts.push(`${hours}h`);
    if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
    parts.push(`${rem}s`);
    return `${parts.join(' ')} (${secs}s)`;
  }

  function getInitials(name) {
    if (!name) return 'U';
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  function createStatusIndicator(status) {
    const span = document.createElement('span');
    span.className = `indicator status-${status}`;
    const dot = document.createElement('span');
    dot.className = 'indicator-dot';
    span.append(dot, document.createTextNode(STATUS_LABELS[status] || status));
    return span;
  }

  function createPriorityPill(priority) {
    const span = document.createElement('span');
    span.className = `pill-tag priority-${priority}`;
    span.textContent = PRIORITY_LABELS[priority] || priority;
    return span;
  }

  function createCategoryTag(category) {
    const span = document.createElement('span');
    span.className = 'pill-tag';
    span.textContent = CATEGORY_LABELS[category] || category;
    return span;
  }

  function createPill(text, extraClass = '') {
    const span = document.createElement('span');
    span.className = extraClass ? `pill-tag ${extraClass}` : 'pill-tag';
    span.textContent = text;
    return span;
  }

  function stopAutoRefresh() {
    if (state.autoRefreshTimer) {
      clearInterval(state.autoRefreshTimer);
      state.autoRefreshTimer = null;
    }
  }

  function closeSidebarMobile() {
    els.sidebar.classList.remove('open');
    els.sidebarBackdrop.classList.add('hidden');
  }

  function closeNotifPopover() {
    els.notifPopover.classList.add('hidden');
    els.notifToggleBtn.setAttribute('aria-expanded', 'false');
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
    stopAutoRefresh();
    els.systemAutorefresh.checked = false;
    setSession('', null);
    state.assignees = [];
    state.currentTicket = null;
    els.loginForm.reset();
    els.ticketForm.reset();
    clearError(els.loginError);
    closeTicketModal();
    closeUserModal();
    closeNotifPopover();
    closeSidebarMobile();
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
      showError(els.loginError, 'Votre session a expiré. Veuillez vous reconnecter.');
      throw new Error('Unauthorized');
    }

    if (!response.ok) {
      throw new Error(data.error || 'Une erreur est survenue.');
    }

    return data;
  }

  function applyRoleVisibility() {
    const admin = isAdmin();
    document.querySelectorAll('.admin-only').forEach((el) => {
      el.classList.toggle('hidden', !admin);
    });
    document.querySelectorAll('.non-admin-only').forEach((el) => {
      el.classList.toggle('hidden', admin);
    });

    els.navMyTicketsLabel.textContent = isTechnician() ? 'Mes interventions' : 'My Tickets';
    els.userName.textContent = state.user.fullName || state.user.email;
    els.userAvatar.textContent = getInitials(state.user.fullName || state.user.email);
    els.userRole.textContent = ROLE_LABELS[state.user.role] || state.user.role;
  }

  function populateAssigneeSelects() {
    const filterCurrent = els.filterAssignee.value;
    els.filterAssignee.replaceChildren();
    [
      { value: '', label: 'Assigné : Tous' },
      { value: 'unassigned', label: 'Non assignés' },
    ].forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      els.filterAssignee.appendChild(option);
    });

    els.detailAssigneeSelect.replaceChildren();
    const unassignedOpt = document.createElement('option');
    unassignedOpt.value = '';
    unassignedOpt.textContent = 'Non assigné';
    els.detailAssigneeSelect.appendChild(unassignedOpt);

    state.assignees.forEach((person) => {
      const roleTag = person.role === 'technician' ? 'Tech' : 'Admin';
      const optFilter = document.createElement('option');
      optFilter.value = String(person.id);
      optFilter.textContent = `${person.fullName} (${roleTag})`;
      els.filterAssignee.appendChild(optFilter);

      const optDetail = document.createElement('option');
      optDetail.value = String(person.id);
      optDetail.textContent = `${person.fullName} · ${roleTag}`;
      els.detailAssigneeSelect.appendChild(optDetail);
    });

    els.filterAssignee.value = filterCurrent;
  }

  async function loadAssignees() {
    if (!isAdmin()) return;
    try {
      const data = await apiRequest('/api/users/assignees');
      state.assignees = data.assignees || [];
      populateAssigneeSelects();
    } catch (_err) {
      // Handled gracefully
    }
  }

  /* ---------------- NOTIFICATIONS (P2) ---------------- */
  function updateNotifBadge(unreadCount) {
    const count = Number(unreadCount) || 0;
    els.notifBadge.textContent = count > 99 ? '99+' : String(count);
    els.notifBadge.classList.toggle('hidden', count === 0);
  }

  function renderNotifications(notifications) {
    els.notifList.replaceChildren();
    if (!notifications.length) {
      const empty = document.createElement('div');
      empty.className = 'notif-empty';
      empty.textContent = 'Aucune notification.';
      els.notifList.appendChild(empty);
      return;
    }

    notifications.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.isRead ? 'notif-item' : 'notif-item unread';

      const title = document.createElement('span');
      title.className = 'notif-item-title';
      if (!item.isRead) {
        const dot = document.createElement('span');
        dot.className = 'legend-dot';
        dot.style.backgroundColor = '#2563eb';
        title.appendChild(dot);
      }
      title.appendChild(document.createTextNode(item.title));

      const msg = document.createElement('span');
      msg.className = 'notif-item-msg';
      msg.textContent = item.message;

      const date = document.createElement('span');
      date.className = 'notif-item-date';
      date.textContent = formatDate(item.createdAt);

      btn.append(title, msg, date);
      btn.addEventListener('click', async () => {
        if (!item.isRead) {
          try {
            const res = await apiRequest(`/api/notifications/${item.id}/read`, {
              method: 'PATCH',
            });
            updateNotifBadge(res.unreadCount);
          } catch (_err) {
            // ignore
          }
        }
        closeNotifPopover();
        if (item.ticketId) {
          await navigate('ticket-detail', { ticketId: item.ticketId });
        }
      });

      els.notifList.appendChild(btn);
    });
  }

  async function loadNotifications() {
    if (!state.token) return;
    try {
      const data = await apiRequest('/api/notifications?limit=25');
      updateNotifBadge(data.unreadCount);
      renderNotifications(data.notifications || []);
    } catch (_err) {
      // ignore transient errors
    }
  }

  /* ---------------- NAVIGATION ---------------- */
  function setActiveNav(viewName) {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      const target = btn.getAttribute('data-view');
      const isMatch =
        target === viewName ||
        (viewName === 'ticket-detail' && target === state.previousListView);
      btn.classList.toggle('active', isMatch);
    });
  }

  async function navigate(viewName, params = {}) {
    if (
      !isAdmin() &&
      (viewName === 'tickets' ||
        viewName === 'users' ||
        viewName === 'system-status' ||
        viewName === 'activity-logs')
    ) {
      viewName = 'dashboard';
    }

    if (viewName !== 'system-status') {
      stopAutoRefresh();
    }

    state.currentView = viewName;
    if (viewName === 'tickets' || viewName === 'my-tickets') {
      state.previousListView = viewName;
    }

    const meta = PAGE_META[viewName] || PAGE_META.dashboard;
    els.pageTitle.textContent =
      viewName === 'ticket-detail' && params.ticketId
        ? `Ticket #${params.ticketId}`
        : viewName === 'my-tickets' && isTechnician()
          ? 'Mes interventions'
          : meta.title;
    els.pageSubtitle.textContent = meta.subtitle;

    setActiveNav(viewName);
    closeSidebarMobile();
    closeNotifPopover();

    els.viewDashboard.classList.toggle('hidden', viewName !== 'dashboard');
    els.viewTickets.classList.toggle(
      'hidden',
      viewName !== 'tickets' && viewName !== 'my-tickets'
    );
    els.viewTicketDetail.classList.toggle('hidden', viewName !== 'ticket-detail');
    els.viewUsers.classList.toggle('hidden', viewName !== 'users');
    els.viewSystemStatus.classList.toggle('hidden', viewName !== 'system-status');
    els.viewActivityLogs.classList.toggle('hidden', viewName !== 'activity-logs');
    els.viewProfile.classList.toggle('hidden', viewName !== 'profile');

    await loadNotifications();

    if (viewName === 'dashboard') {
      await loadDashboard();
    } else if (viewName === 'tickets' || viewName === 'my-tickets') {
      await loadTickets();
    } else if (viewName === 'ticket-detail' && params.ticketId) {
      await loadTicketDetail(params.ticketId);
    } else if (viewName === 'users') {
      await loadUsers();
    } else if (viewName === 'system-status') {
      await loadSystemStatus();
      if (els.systemAutorefresh.checked) {
        startAutoRefresh();
      }
    } else if (viewName === 'activity-logs') {
      await loadActivityLogs();
    } else if (viewName === 'profile') {
      await loadProfile();
    }
  }

  /* ---------------- DASHBOARD (P1 ROLE-PERSONALIZED) ---------------- */
  function renderKpis(summary) {
    els.kpiGrid.replaceChildren();

    let cards = [];
    if (isAdmin()) {
      cards = [
        { label: 'Total', value: summary.total, hint: 'Plateforme' },
        { label: 'Ouverts', value: summary.open, hint: 'À affecter', dot: '#2563eb' },
        {
          label: 'Actifs',
          value: summary.assigned + summary.inProgress + summary.pending,
          hint: `${summary.inProgress} en cours · ${summary.pending} attente`,
          dot: '#d97706',
        },
        {
          label: 'À valider',
          value: summary.pendingValidation,
          hint: 'Résolutions tech',
          danger: summary.pendingValidation > 0,
        },
        {
          label: 'Critiques',
          value: summary.critical,
          hint: 'Priorité P1',
          danger: summary.critical > 0,
        },
        { label: 'Non assignés', value: summary.unassigned, hint: 'Sans technicien' },
      ];
    } else if (isTechnician()) {
      cards = [
        { label: 'Assignés à moi', value: summary.assignedToMe, hint: 'Ma charge' },
        { label: 'À démarrer', value: summary.assigned, hint: 'Statut assigné', dot: '#6366f1' },
        { label: 'En cours', value: summary.inProgress, hint: 'Traitement actif', dot: '#d97706' },
        { label: 'En attente', value: summary.pending, hint: 'Bloqués / tiers', dot: '#a16207' },
        {
          label: 'En validation',
          value: summary.pendingValidation,
          hint: 'Attente admin',
          dot: '#059669',
        },
        {
          label: 'Critiques',
          value: summary.critical,
          hint: 'Priorité P1',
          danger: summary.critical > 0,
        },
      ];
    } else {
      cards = [
        { label: 'Mes tickets', value: summary.total, hint: 'Total déclarés' },
        { label: 'Ouverts', value: summary.open, hint: 'En attente', dot: '#2563eb' },
        {
          label: 'En traitement',
          value: summary.assigned + summary.inProgress + summary.pending,
          hint: 'Pris en charge',
          dot: '#d97706',
        },
        {
          label: 'Résolus / Fermés',
          value: summary.resolved + summary.closed,
          hint: `${summary.closed} clôturé(s)`,
          dot: '#059669',
        },
        {
          label: 'Critiques',
          value: summary.critical,
          hint: 'Priorité P1',
          danger: summary.critical > 0,
        },
      ];
    }

    cards.forEach((card) => {
      const el = document.createElement('div');
      el.className = 'kpi-cell';

      const label = document.createElement('span');
      label.className = 'kpi-label';
      if (card.dot) {
        const dot = document.createElement('span');
        dot.className = 'legend-dot';
        dot.style.backgroundColor = card.dot;
        label.appendChild(dot);
      }
      label.appendChild(document.createTextNode(card.label));

      const val = document.createElement('strong');
      val.className = card.danger ? 'kpi-value kpi-danger' : 'kpi-value';
      val.textContent = String(card.value);

      const hint = document.createElement('span');
      hint.className = 'kpi-hint';
      hint.textContent = card.hint;

      el.append(label, val, hint);
      els.kpiGrid.appendChild(el);
    });
  }

  function renderPendingResolutions(items) {
    const show = isAdmin() && items && items.length > 0;
    els.dashboardPendingPanel.classList.toggle('hidden', !show);
    if (!show) return;

    els.dashboardPendingCount.textContent = String(items.length);
    els.dashboardPendingBody.replaceChildren();

    items.forEach((ticket) => {
      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.addEventListener('click', () => navigate('ticket-detail', { ticketId: ticket.id }));

      const tdId = document.createElement('td');
      tdId.className = 'cell-id';
      tdId.textContent = `#${ticket.id}`;

      const tdTitle = document.createElement('td');
      tdTitle.className = 'cell-title';
      tdTitle.textContent = ticket.title;

      const tdBy = document.createElement('td');
      tdBy.textContent = ticket.resolutionSubmittedByName || ticket.assigneeName || '—';

      const tdNote = document.createElement('td');
      const excerpt = document.createElement('span');
      excerpt.className = 'cell-excerpt';
      excerpt.textContent = ticket.resolutionNote || '—';
      tdNote.appendChild(excerpt);

      const tdAct = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ticket-link-btn';
      btn.textContent = 'Examiner';
      tdAct.appendChild(btn);

      tr.append(tdId, tdTitle, tdBy, tdNote, tdAct);
      els.dashboardPendingBody.appendChild(tr);
    });
  }

  function renderDonutChart(container, dataMap, labelsMap, colorsMap) {
    container.replaceChildren();
    const entries = Object.keys(labelsMap).map((key) => ({
      key,
      label: labelsMap[key],
      color: colorsMap[key],
      value: Number(dataMap[key] || 0),
    }));
    const total = entries.reduce((sum, e) => sum + e.value, 0);

    const wrap = document.createElement('div');
    wrap.className = 'donut-wrap';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 42 42');
    svg.setAttribute('class', 'donut-svg');

    const bgCircle = document.createElementNS(svgNS, 'circle');
    bgCircle.setAttribute('cx', '21');
    bgCircle.setAttribute('cy', '21');
    bgCircle.setAttribute('r', '15.9155');
    bgCircle.setAttribute('fill', 'transparent');
    bgCircle.setAttribute('stroke', '#f0f0f2');
    bgCircle.setAttribute('stroke-width', '3.8');
    svg.appendChild(bgCircle);

    if (total > 0) {
      let offset = 25;
      entries.forEach((item) => {
        if (item.value <= 0) return;
        const pct = (item.value / total) * 100;
        const circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', '21');
        circle.setAttribute('cy', '21');
        circle.setAttribute('r', '15.9155');
        circle.setAttribute('fill', 'transparent');
        circle.setAttribute('stroke', item.color);
        circle.setAttribute('stroke-width', '3.8');
        circle.setAttribute('stroke-dasharray', `${pct} ${100 - pct}`);
        circle.setAttribute('stroke-dashoffset', String(offset));
        svg.appendChild(circle);
        offset -= pct;
      });
    }

    const centerText = document.createElementNS(svgNS, 'text');
    centerText.setAttribute('x', '21');
    centerText.setAttribute('y', '22.8');
    centerText.setAttribute('text-anchor', 'middle');
    centerText.setAttribute('font-size', '7.2');
    centerText.setAttribute('font-weight', '700');
    centerText.setAttribute('fill', '#09090b');
    centerText.textContent = String(total);
    svg.appendChild(centerText);

    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    entries.forEach((item) => {
      const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'legend-row';

      const left = document.createElement('span');
      left.className = 'legend-label';
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.backgroundColor = item.color;
      left.append(dot, document.createTextNode(item.label));

      const right = document.createElement('span');
      right.className = 'legend-value';
      right.textContent = `${item.value} · ${pct}%`;

      row.append(left, right);
      legend.appendChild(row);
    });

    wrap.append(svg, legend);
    container.appendChild(wrap);
  }

  function renderBarChart(container, dataMap, labelsMap, colorsMap) {
    container.replaceChildren();
    const entries = Object.keys(labelsMap).map((key) => ({
      key,
      label: labelsMap[key],
      color: colorsMap[key],
      value: Number(dataMap[key] || 0),
    }));
    const total = entries.reduce((sum, e) => sum + e.value, 0);

    entries.forEach((item) => {
      const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'bar-row';

      const header = document.createElement('div');
      header.className = 'bar-header';
      const lbl = document.createElement('span');
      lbl.textContent = item.label;
      const val = document.createElement('span');
      val.className = 'legend-value';
      val.textContent = `${item.value} · ${pct}%`;
      header.append(lbl, val);

      const track = document.createElement('div');
      track.className = 'bar-track';
      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = item.color;
      track.appendChild(fill);

      row.append(header, track);
      container.appendChild(row);
    });
  }

  function renderDashboardRecent(tickets) {
    els.dashboardRecentBody.replaceChildren();
    if (!tickets.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.className = 'table-empty-cell';
      td.textContent = 'Aucun ticket enregistré.';
      tr.appendChild(td);
      els.dashboardRecentBody.appendChild(tr);
      return;
    }

    tickets.forEach((ticket) => {
      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.addEventListener('click', () => navigate('ticket-detail', { ticketId: ticket.id }));

      const tdId = document.createElement('td');
      tdId.className = 'cell-id';
      tdId.textContent = `#${ticket.id}`;

      const tdTitle = document.createElement('td');
      const titleSpan = document.createElement('span');
      titleSpan.className = 'cell-title';
      titleSpan.textContent = ticket.title;
      tdTitle.appendChild(titleSpan);

      const tdCat = document.createElement('td');
      tdCat.appendChild(createCategoryTag(ticket.category));

      const tdPrio = document.createElement('td');
      tdPrio.appendChild(createPriorityPill(ticket.priority));

      const tdStat = document.createElement('td');
      tdStat.appendChild(createStatusIndicator(ticket.status));

      const tdAssignee = document.createElement('td');
      tdAssignee.textContent = ticket.assigneeName || '—';

      const tdDate = document.createElement('td');
      tdDate.className = 'cell-date';
      tdDate.textContent = formatDate(ticket.createdAt);

      tr.append(tdId, tdTitle, tdCat, tdPrio, tdStat, tdAssignee, tdDate);
      els.dashboardRecentBody.appendChild(tr);
    });
  }

  async function loadDashboard() {
    clearError(els.dashboardError);
    try {
      const stats = await apiRequest('/api/dashboard/stats');
      renderKpis(stats.summary);
      renderPendingResolutions(stats.pendingResolutions || []);
      renderDonutChart(els.chartStatus, stats.byStatus, STATUS_LABELS, STATUS_COLORS);
      renderBarChart(els.chartPriority, stats.byPriority, PRIORITY_LABELS, PRIORITY_COLORS);
      renderBarChart(els.chartCategory, stats.byCategory, CATEGORY_LABELS, CATEGORY_COLORS);
      renderDashboardRecent(stats.recentTickets || []);

      if (isAdmin()) {
        const activeCount =
          stats.summary.open +
          stats.summary.assigned +
          stats.summary.inProgress +
          stats.summary.pending;
        els.navTicketsBadge.textContent = String(activeCount);
        els.navTicketsBadge.classList.remove('hidden');
      }
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.dashboardError, err.message);
      }
    }
  }

  /* ---------------- TICKETS TABLE ---------------- */
  function renderTicketsLoading() {
    els.ticketsTableBody.replaceChildren();
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = isAdmin() ? 9 : 8;
    td.className = 'table-empty-cell';
    td.textContent = 'Chargement...';
    tr.appendChild(td);
    els.ticketsTableBody.appendChild(tr);
  }

  function renderTicketsTable(tickets) {
    els.ticketsTableBody.replaceChildren();
    const admin = isAdmin();

    if (!tickets.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = admin ? 9 : 8;
      td.className = 'table-empty-cell';
      td.textContent = 'Aucun ticket trouvé.';
      tr.appendChild(td);
      els.ticketsTableBody.appendChild(tr);
      return;
    }

    tickets.forEach((ticket) => {
      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.addEventListener('click', () => navigate('ticket-detail', { ticketId: ticket.id }));

      const tdId = document.createElement('td');
      tdId.className = 'cell-id';
      tdId.textContent = `#${ticket.id}`;

      const tdIncident = document.createElement('td');
      const titleSpan = document.createElement('span');
      titleSpan.className = 'cell-title';
      titleSpan.textContent = ticket.title;
      const metaBits = [ticket.location, ticket.equipment].filter(Boolean).join(' · ');
      const excerpt = document.createElement('span');
      excerpt.className = 'cell-excerpt';
      excerpt.textContent = metaBits || ticket.description;
      tdIncident.append(titleSpan, excerpt);

      const tdCat = document.createElement('td');
      tdCat.appendChild(createCategoryTag(ticket.category));

      const tdPrio = document.createElement('td');
      tdPrio.appendChild(createPriorityPill(ticket.priority));

      const tdStat = document.createElement('td');
      tdStat.appendChild(createStatusIndicator(ticket.status));

      tr.append(tdId, tdIncident, tdCat, tdPrio, tdStat);

      if (admin) {
        const tdAuthor = document.createElement('td');
        tdAuthor.textContent = ticket.authorName || ticket.authorEmail;
        tr.appendChild(tdAuthor);
      }

      const tdAssignee = document.createElement('td');
      tdAssignee.textContent = ticket.assigneeName || '—';

      const tdUpdated = document.createElement('td');
      tdUpdated.className = 'cell-date';
      tdUpdated.textContent = formatDate(ticket.updatedAt || ticket.createdAt);

      const tdAction = document.createElement('td');
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ticket-link-btn';
      openBtn.textContent = 'Ouvrir';
      openBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        navigate('ticket-detail', { ticketId: ticket.id });
      });
      tdAction.appendChild(openBtn);

      tr.append(tdAssignee, tdUpdated, tdAction);
      els.ticketsTableBody.appendChild(tr);
    });
  }

  async function loadTickets() {
    clearError(els.ticketsError);
    renderTicketsLoading();

    const params = new URLSearchParams();
    if (state.currentView === 'my-tickets') params.set('scope', 'mine');
    if (els.filterStatus.value) params.set('status', els.filterStatus.value);
    if (els.filterPriority.value) params.set('priority', els.filterPriority.value);
    if (els.filterCategory.value) params.set('category', els.filterCategory.value);
    if (isAdmin() && els.filterAssignee.value) params.set('assignedTo', els.filterAssignee.value);
    if (els.ticketsSearch.value.trim()) params.set('search', els.ticketsSearch.value.trim());

    const [sortBy, sortDir] = (els.filterSort.value || 'created_at:desc').split(':');
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);

    try {
      const data = await apiRequest(`/api/tickets?${params.toString()}`);
      renderTicketsTable(data.tickets || []);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.ticketsError, err.message);
        els.ticketsTableBody.replaceChildren();
      }
    }
  }

  /* ---------------- TICKET DETAIL ---------------- */
  function formatHistoryText(entry) {
    const map = {
      created: 'Ticket créé',
      edited: `Champ modifié (${entry.fieldName || 'détails'})`,
      status_changed: `Statut : ${STATUS_LABELS[entry.oldValue] || entry.oldValue} → ${
        STATUS_LABELS[entry.newValue] || entry.newValue
      }`,
      priority_changed: `Priorité : ${PRIORITY_LABELS[entry.oldValue] || entry.oldValue} → ${
        PRIORITY_LABELS[entry.newValue] || entry.newValue
      }`,
      category_changed: `Catégorie : ${CATEGORY_LABELS[entry.oldValue] || entry.oldValue} → ${
        CATEGORY_LABELS[entry.newValue] || entry.newValue
      }`,
      assigned: `Affecté à ${entry.newValue}`,
      unassigned: `Désassigné (${entry.oldValue})`,
      resolution_submitted: 'Résolution soumise pour validation',
      resolution_approved: 'Résolution validée (ticket clôturé)',
      resolution_rejected: 'Résolution refusée (retour en cours)',
      comment_added: 'Commentaire publié',
    };
    return map[entry.action] || entry.action;
  }

  function renderTechWorkflow(ticket) {
    const isAssignedTech = isTechnician() && ticket.assignedTo === state.user.id;
    const canAct =
      isAssignedTech && ['assigned', 'in_progress', 'pending'].includes(ticket.status);

    els.techWorkflowCard.classList.toggle('hidden', !canAct);
    if (!canAct) return;

    els.techStatusActions.replaceChildren();
    const transitions = {
      assigned: [
        { status: 'in_progress', label: 'Démarrer (En cours)' },
        { status: 'pending', label: 'Mettre en attente' },
      ],
      in_progress: [
        { status: 'pending', label: 'Mettre en attente' },
      ],
      pending: [{ status: 'in_progress', label: 'Reprendre (En cours)' }],
    };

    (transitions[ticket.status] || []).forEach((action) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm';
      btn.textContent = action.label;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await apiRequest(`/api/tickets/${ticket.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: action.status }),
          });
          showToast(`Statut passé à ${STATUS_LABELS[action.status]}.`, 'success');
          await loadTicketDetail(ticket.id);
        } catch (err) {
          if (err.message !== 'Unauthorized') showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
      els.techStatusActions.appendChild(btn);
    });
  }

  function renderResolutionSection(ticket) {
    const hasResolution = ticket.resolutionStatus && ticket.resolutionStatus !== 'none';
    els.detailResolutionCard.classList.toggle('hidden', !hasResolution);
    if (!hasResolution) return;

    const badgeClass =
      ticket.resolutionStatus === 'approved'
        ? 'badge-ok'
        : ticket.resolutionStatus === 'rejected'
          ? 'badge-error'
          : 'priority-high';

    els.detailResolutionBadge.replaceChildren(
      createPill(
        RESOLUTION_LABELS[ticket.resolutionStatus] || ticket.resolutionStatus,
        badgeClass
      )
    );

    els.detailResolutionSummary.replaceChildren();
    if (ticket.resolutionNote) {
      const note = document.createElement('div');
      note.className = 'resolution-note-box';
      note.textContent = ticket.resolutionNote;
      els.detailResolutionSummary.appendChild(note);
    }

    const meta = document.createElement('div');
    meta.className = 'muted';
    meta.textContent = `Soumis par ${ticket.resolutionSubmittedByName || 'Technicien'} le ${formatDate(
      ticket.resolutionSubmittedAt
    )}`;
    els.detailResolutionSummary.appendChild(meta);

    if (ticket.resolutionReviewNote) {
      const rev = document.createElement('div');
      rev.className = 'muted';
      rev.textContent = `Révision (${ticket.resolutionReviewedByName || 'Admin'}) : ${
        ticket.resolutionReviewNote
      }`;
      els.detailResolutionSummary.appendChild(rev);
    }

    const showAdminReview = isAdmin() && ticket.resolutionStatus === 'pending_validation';
    els.adminReviewBox.classList.toggle('hidden', !showAdminReview);
    if (showAdminReview) {
      els.reviewNoteInput.value = '';
    }
  }

  function renderTicketDetail(data) {
    const { ticket, comments, history } = data;
    state.currentTicket = ticket;

    els.pageTitle.textContent = `Ticket #${ticket.id}`;
    els.detailId.textContent = `#${ticket.id}`;
    els.detailTitle.textContent = ticket.title;
    els.detailDescription.textContent = ticket.description;

    const canEdit =
      isAdmin() || (ticket.createdBy === state.user.id && ticket.status === 'open');
    els.detailEditBtn.classList.toggle('hidden', !canEdit);

    els.detailBadges.replaceChildren(
      createCategoryTag(ticket.category),
      createPriorityPill(ticket.priority),
      createStatusIndicator(ticket.status)
    );

    els.detailMeta.replaceChildren();
    [
      `Demandeur : ${ticket.authorName || ticket.authorEmail}`,
      `Assigné : ${ticket.assigneeName || 'Non assigné'}`,
      `Créé le ${formatDate(ticket.createdAt)}`,
      `Mis à jour le ${formatDate(ticket.updatedAt)}`,
    ].forEach((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      els.detailMeta.appendChild(span);
    });

    els.detailAssetRow.replaceChildren();
    const hasAssets = Boolean(ticket.location || ticket.equipment);
    els.detailAssetRow.classList.toggle('hidden', !hasAssets);
    if (ticket.location) {
      els.detailAssetRow.appendChild(createPill(`Lieu : ${ticket.location}`));
    }
    if (ticket.equipment) {
      els.detailAssetRow.appendChild(createPill(`Équipement : ${ticket.equipment}`));
    }

    renderResolutionSection(ticket);
    renderTechWorkflow(ticket);

    if (isAdmin()) {
      els.detailStatusSelect.value = ticket.status;
      els.detailPrioritySelect.value = ticket.priority;
      els.detailCategorySelect.value = ticket.category || 'other';
      els.detailAssigneeSelect.value = ticket.assignedTo ? String(ticket.assignedTo) : '';
    } else {
      els.detailReadonlyProps.replaceChildren();
      [
        ['Statut', STATUS_LABELS[ticket.status] || ticket.status],
        ['Priorité', PRIORITY_LABELS[ticket.priority] || ticket.priority],
        ['Catégorie', CATEGORY_LABELS[ticket.category] || ticket.category],
        ['Assigné à', ticket.assigneeName || 'Non assigné'],
        ['Localisation', ticket.location || '—'],
        ['Équipement', ticket.equipment || '—'],
        ['Créé le', formatDate(ticket.createdAt)],
        ['Mis à jour le', formatDate(ticket.updatedAt)],
      ].forEach(([label, value]) => {
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.textContent = value;
        els.detailReadonlyProps.append(dt, dd);
      });
    }

    els.detailCommentsCount.textContent = String(comments.length);
    els.detailCommentsList.replaceChildren();
    if (!comments.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Aucun commentaire.';
      els.detailCommentsList.appendChild(empty);
    } else {
      comments.forEach((comment) => {
        const box = document.createElement('div');
        box.className =
          comment.authorRole === 'admin' || comment.authorRole === 'technician'
            ? 'comment-item comment-admin'
            : 'comment-item';

        const header = document.createElement('div');
        header.className = 'comment-header';

        const author = document.createElement('span');
        author.className = 'comment-author';
        author.appendChild(document.createTextNode(comment.authorName || comment.authorEmail));
        author.appendChild(createPill(ROLE_LABELS[comment.authorRole] || comment.authorRole));

        const date = document.createElement('span');
        date.className = 'comment-date';
        date.textContent = formatDate(comment.createdAt);

        header.append(author, date);

        const body = document.createElement('p');
        body.className = 'comment-body';
        body.textContent = comment.body;

        box.append(header, body);
        els.detailCommentsList.appendChild(box);
      });
    }

    els.detailHistoryList.replaceChildren();
    if (!history.length) {
      const li = document.createElement('li');
      li.className = 'muted';
      li.textContent = 'Aucun événement.';
      els.detailHistoryList.appendChild(li);
    } else {
      history.forEach((entry) => {
        const li = document.createElement('li');
        li.className = 'timeline-item';

        const summary = document.createElement('div');
        summary.className = 'timeline-summary';
        summary.textContent = formatHistoryText(entry);

        const meta = document.createElement('div');
        meta.className = 'timeline-meta';
        meta.textContent = `${entry.actorName || entry.actorEmail} · ${formatDate(entry.createdAt)}`;

        li.append(summary, meta);
        els.detailHistoryList.appendChild(li);
      });
    }
  }

  async function loadTicketDetail(ticketId) {
    clearError(els.detailError);
    els.detailContent.classList.add('hidden');
    els.detailLoading.classList.remove('hidden');

    try {
      const data = await apiRequest(`/api/tickets/${ticketId}`);
      renderTicketDetail(data);
      els.detailContent.classList.remove('hidden');
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.detailError, err.message);
      }
    } finally {
      els.detailLoading.classList.add('hidden');
    }
  }

  /* ---------------- USERS MANAGEMENT (P0 ADMIN) ---------------- */
  async function loadUsers() {
    clearError(els.usersError);
    els.usersTableBody.replaceChildren();
    const loadingTr = document.createElement('tr');
    const loadingTd = document.createElement('td');
    loadingTd.colSpan = 5;
    loadingTd.className = 'table-empty-cell';
    loadingTd.textContent = 'Chargement...';
    loadingTr.appendChild(loadingTd);
    els.usersTableBody.appendChild(loadingTr);

    const params = new URLSearchParams();
    if (els.usersFilterRole.value) params.set('role', els.usersFilterRole.value);
    if (els.usersSearch.value.trim()) params.set('search', els.usersSearch.value.trim());
    const query = params.toString() ? `?${params.toString()}` : '';

    try {
      const data = await apiRequest(`/api/users${query}`);
      const users = data.users || [];
      els.usersTableBody.replaceChildren();

      if (!users.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.className = 'table-empty-cell';
        td.textContent = 'Aucun utilisateur trouvé.';
        tr.appendChild(td);
        els.usersTableBody.appendChild(tr);
        return;
      }

      users.forEach((u) => {
        const isSelf = u.id === state.user.id;
        const tr = document.createElement('tr');

        const tdUser = document.createElement('td');
        const nameEl = document.createElement('span');
        nameEl.className = 'cell-title';
        nameEl.textContent = u.fullName;
        const emailEl = document.createElement('span');
        emailEl.className = 'cell-excerpt';
        emailEl.textContent = u.email;
        tdUser.append(nameEl, emailEl);

        const tdDept = document.createElement('td');
        tdDept.textContent = [u.department, u.location].filter(Boolean).join(' · ') || '—';

        const tdRole = document.createElement('td');
        const roleSelect = document.createElement('select');
        roleSelect.className = 'select-input';
        roleSelect.disabled = isSelf;
        ['user', 'technician', 'admin'].forEach((r) => {
          const opt = document.createElement('option');
          opt.value = r;
          opt.textContent = ROLE_LABELS[r];
          if (r === u.role) opt.selected = true;
          roleSelect.appendChild(opt);
        });
        roleSelect.addEventListener('change', async () => {
          roleSelect.disabled = true;
          try {
            await apiRequest(`/api/users/${u.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ role: roleSelect.value }),
            });
            showToast(`Rôle de ${u.fullName} mis à jour.`, 'success');
            await loadAssignees();
          } catch (err) {
            roleSelect.value = u.role;
            if (err.message !== 'Unauthorized') showToast(err.message, 'error');
          } finally {
            roleSelect.disabled = isSelf;
          }
        });
        tdRole.appendChild(roleSelect);

        const tdStatus = document.createElement('td');
        tdStatus.appendChild(
          createPill(u.isActive ? 'Actif' : 'Désactivé', u.isActive ? 'badge-ok' : 'badge-error')
        );

        const tdActions = document.createElement('td');
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = u.isActive ? 'btn btn-danger-ghost btn-sm' : 'btn btn-ghost btn-sm';
        toggleBtn.textContent = u.isActive ? 'Désactiver' : 'Réactiver';
        toggleBtn.disabled = isSelf;
        toggleBtn.addEventListener('click', async () => {
          toggleBtn.disabled = true;
          try {
            await apiRequest(`/api/users/${u.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ isActive: !u.isActive }),
            });
            showToast(`Statut de ${u.fullName} modifié.`, 'success');
            await Promise.all([loadUsers(), loadAssignees()]);
          } catch (err) {
            if (err.message !== 'Unauthorized') showToast(err.message, 'error');
            toggleBtn.disabled = isSelf;
          }
        });
        tdActions.appendChild(toggleBtn);

        tr.append(tdUser, tdDept, tdRole, tdStatus, tdActions);
        els.usersTableBody.appendChild(tr);
      });
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.usersError, err.message);
        els.usersTableBody.replaceChildren();
      }
    }
  }

  /* ---------------- SYSTEM STATUS ---------------- */
  function startAutoRefresh() {
    stopAutoRefresh();
    state.autoRefreshTimer = setInterval(() => {
      if (state.currentView === 'system-status') {
        loadSystemStatus();
      }
    }, 5000);
  }

  function renderSystemStatus(status) {
    const healthy = status.api.status === 'ok' && status.database.status === 'ok';
    els.systemOverallBanner.className = healthy
      ? 'status-banner healthy'
      : 'status-banner degraded';
    els.systemBannerText.textContent = healthy
      ? 'API & PostgreSQL opérationnels'
      : 'Service dégradé — PostgreSQL indisponible';

    els.sysVersion.textContent = status.version;
    els.sysDeploymentId.textContent = status.deploymentId;
    els.sysHostname.textContent = status.hostname;
    els.sysEnvironment.textContent = status.environment;
    els.sysUptime.textContent = formatUptime(status.uptimeSeconds);
    els.sysStartedAt.textContent = `Démarré : ${formatDate(status.startedAt)}`;
    els.sysRuntime.textContent = `Node ${status.api.nodeVersion}`;
    els.sysPid.textContent = `PID ${status.api.pid} · API ${status.api.status.toUpperCase()}`;
    els.sysLastChecked.textContent = `Sonde : ${formatDate(status.timestamp)}`;

    els.systemChecksBody.replaceChildren();
    const rows = [
      {
        probe: 'Liveness (API)',
        endpoint: status.checks.health.endpoint,
        ok: status.checks.health.status === 'ok',
        statusText: status.checks.health.status.toUpperCase(),
        httpStatus: status.checks.health.httpStatus,
        details: `Instance ${status.hostname} · uptime ${status.uptimeSeconds}s`,
      },
      {
        probe: 'Readiness (PostgreSQL)',
        endpoint: status.checks.readiness.endpoint,
        ok: status.checks.readiness.status === 'ready',
        statusText: status.checks.readiness.status.toUpperCase(),
        httpStatus: status.checks.readiness.httpStatus,
        details:
          status.database.status === 'ok'
            ? `${status.database.latencyMs} ms${
                status.database.name ? ` · ${status.database.name}` : ''
              }${status.database.serverVersion ? ` · PostgreSQL ${status.database.serverVersion}` : ''}`
            : `${status.database.error || 'Connexion refusée'} (${status.database.latencyMs} ms)`,
      },
    ];

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const tdProbe = document.createElement('td');
      tdProbe.className = 'cell-title';
      tdProbe.textContent = row.probe;

      const tdEp = document.createElement('td');
      const code = document.createElement('span');
      code.className = 'code-chip';
      code.textContent = `GET ${row.endpoint}`;
      tdEp.appendChild(code);

      const tdStatus = document.createElement('td');
      tdStatus.appendChild(createPill(row.statusText, row.ok ? 'badge-ok' : 'badge-error'));

      const tdHttp = document.createElement('td');
      tdHttp.className = 'cell-id';
      tdHttp.textContent = String(row.httpStatus);

      const tdDetails = document.createElement('td');
      tdDetails.textContent = row.details;

      tr.append(tdProbe, tdEp, tdStatus, tdHttp, tdDetails);
      els.systemChecksBody.appendChild(tr);
    });
  }

  async function loadSystemStatus() {
    clearError(els.systemError);
    try {
      const status = await apiRequest('/api/system/status');
      renderSystemStatus(status);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.systemError, err.message);
      }
    }
  }

  /* ---------------- ACTIVITY LOGS ---------------- */
  async function loadActivityLogs() {
    clearError(els.activityError);
    els.activityTableBody.replaceChildren();
    const loadingRow = document.createElement('tr');
    const loadingTd = document.createElement('td');
    loadingTd.colSpan = 5;
    loadingTd.className = 'table-empty-cell';
    loadingTd.textContent = 'Chargement...';
    loadingRow.appendChild(loadingTd);
    els.activityTableBody.appendChild(loadingRow);

    const params = new URLSearchParams();
    if (els.activityFilterAction.value) params.set('action', els.activityFilterAction.value);
    const query = params.toString() ? `?${params.toString()}` : '';

    try {
      const data = await apiRequest(`/api/activity-logs${query}`);
      const logs = data.logs || [];
      els.activityTableBody.replaceChildren();

      if (!logs.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.className = 'table-empty-cell';
        td.textContent = 'Aucune activité enregistrée.';
        tr.appendChild(td);
        els.activityTableBody.appendChild(tr);
        return;
      }

      logs.forEach((entry) => {
        const tr = document.createElement('tr');

        const tdDate = document.createElement('td');
        tdDate.className = 'cell-date';
        tdDate.textContent = formatDate(entry.createdAt);

        const tdActor = document.createElement('td');
        tdActor.textContent = entry.actorName || entry.actorEmail;

        const tdAction = document.createElement('td');
        tdAction.appendChild(createPill(ACTIVITY_LABELS[entry.action] || entry.action));

        const tdEntity = document.createElement('td');
        if (entry.entityType === 'ticket' && entry.entityId && entry.action !== 'ticket_deleted') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ticket-link-btn cell-id';
          btn.textContent = `#${entry.entityId}`;
          btn.addEventListener('click', () =>
            navigate('ticket-detail', { ticketId: entry.entityId })
          );
          tdEntity.appendChild(btn);
        } else if (entry.entityId) {
          tdEntity.className = 'cell-id';
          tdEntity.textContent = `${entry.entityType} #${entry.entityId}`;
        } else {
          tdEntity.textContent = '—';
        }

        const tdSummary = document.createElement('td');
        tdSummary.textContent = entry.summary;

        tr.append(tdDate, tdActor, tdAction, tdEntity, tdSummary);
        els.activityTableBody.appendChild(tr);
      });
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.activityError, err.message);
        els.activityTableBody.replaceChildren();
      }
    }
  }

  /* ---------------- PROFILE (P2) ---------------- */
  async function loadProfile() {
    clearError(els.profileError);
    clearError(els.passwordError);
    els.passwordForm.reset();

    try {
      const data = await apiRequest('/api/profile');
      const p = data.profile;
      els.profileEmail.value = p.email;
      els.profileRole.value = ROLE_LABELS[p.role] || p.role;
      els.profileName.value = p.fullName || '';
      els.profileDepartment.value = p.department || '';
      els.profilePhone.value = p.phone || '';
      els.profileLocation.value = p.location || '';
    } catch (err) {
      if (err.message !== 'Unauthorized') showError(els.profileError, err.message);
    }
  }

  /* ---------------- MODALS ---------------- */
  function openCreateTicketModal() {
    state.editingTicketId = null;
    els.createModalTitle.textContent = 'Nouveau ticket d’incident';
    els.ticketSubmit.textContent = 'Créer le ticket';
    clearError(els.ticketFormError);
    els.ticketForm.reset();
    els.createModal.classList.remove('hidden');
    els.ticketTitle.focus();
  }

  function openEditTicketModal(ticket) {
    state.editingTicketId = ticket.id;
    els.createModalTitle.textContent = `Modifier le ticket #${ticket.id}`;
    els.ticketSubmit.textContent = 'Enregistrer';
    clearError(els.ticketFormError);
    els.ticketTitle.value = ticket.title || '';
    els.ticketCategory.value = ticket.category || 'other';
    els.ticketLocation.value = ticket.location || '';
    els.ticketEquipment.value = ticket.equipment || '';
    els.ticketDescription.value = ticket.description || '';
    els.createModal.classList.remove('hidden');
    els.ticketTitle.focus();
  }

  function closeTicketModal() {
    state.editingTicketId = null;
    els.createModal.classList.add('hidden');
  }

  function openUserModal() {
    clearError(els.createUserError);
    els.createUserForm.reset();
    els.userModal.classList.remove('hidden');
    els.newUserName.focus();
  }

  function closeUserModal() {
    els.userModal.classList.add('hidden');
  }

  /* ---------------- EVENT LISTENERS ---------------- */
  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError(els.loginError);
    els.loginSubmit.disabled = true;
    els.loginSubmit.textContent = 'Connexion...';

    try {
      const data = await apiRequest('/login', {
        method: 'POST',
        body: JSON.stringify({
          email: els.loginEmail.value.trim(),
          password: els.loginPassword.value,
        }),
      });
      setSession(data.token, data.user);
      await enterPortal();
    } catch (err) {
      showError(els.loginError, err.message);
    } finally {
      els.loginSubmit.disabled = false;
      els.loginSubmit.textContent = 'Se connecter';
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    try {
      if (state.token) {
        await apiRequest('/logout', { method: 'POST' });
      }
    } catch (_err) {
      // Clear local session regardless
    } finally {
      clearSession();
    }
  });

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-view')));
  });

  els.openProfileBtn.addEventListener('click', () => navigate('profile'));

  els.sidebarOpenBtn.addEventListener('click', () => {
    els.sidebar.classList.add('open');
    els.sidebarBackdrop.classList.remove('hidden');
  });
  els.sidebarCloseBtn.addEventListener('click', closeSidebarMobile);
  els.sidebarBackdrop.addEventListener('click', closeSidebarMobile);

  els.notifToggleBtn.addEventListener('click', async (event) => {
    event.stopPropagation();
    const isHidden = els.notifPopover.classList.contains('hidden');
    if (isHidden) {
      await loadNotifications();
      els.notifPopover.classList.remove('hidden');
      els.notifToggleBtn.setAttribute('aria-expanded', 'true');
    } else {
      closeNotifPopover();
    }
  });

  els.notifReadAllBtn.addEventListener('click', async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await loadNotifications();
    } catch (err) {
      if (err.message !== 'Unauthorized') showToast(err.message, 'error');
    }
  });

  document.addEventListener('click', (event) => {
    if (
      !els.notifPopover.classList.contains('hidden') &&
      !els.notifPopover.contains(event.target) &&
      !els.notifToggleBtn.contains(event.target)
    ) {
      closeNotifPopover();
    }
  });

  els.openCreateModalBtn.addEventListener('click', openCreateTicketModal);
  els.closeCreateModalBtn.addEventListener('click', closeTicketModal);
  els.cancelCreateModalBtn.addEventListener('click', closeTicketModal);
  els.createModal.addEventListener('click', (event) => {
    if (event.target === els.createModal) closeTicketModal();
  });

  els.openUserModalBtn.addEventListener('click', openUserModal);
  els.closeUserModalBtn.addEventListener('click', closeUserModal);
  els.cancelUserModalBtn.addEventListener('click', closeUserModal);
  els.userModal.addEventListener('click', (event) => {
    if (event.target === els.userModal) closeUserModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeTicketModal();
      closeUserModal();
      closeNotifPopover();
    }
  });

  els.ticketForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError(els.ticketFormError);
    els.ticketSubmit.disabled = true;

    const payload = {
      title: els.ticketTitle.value.trim(),
      category: els.ticketCategory.value,
      location: els.ticketLocation.value.trim() || null,
      equipment: els.ticketEquipment.value.trim() || null,
      description: els.ticketDescription.value.trim(),
    };

    try {
      if (state.editingTicketId) {
        const ticketId = state.editingTicketId;
        await apiRequest(`/api/tickets/${ticketId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        closeTicketModal();
        showToast(`Ticket #${ticketId} modifié.`, 'success');
        await loadTicketDetail(ticketId);
      } else {
        const data = await apiRequest('/api/tickets', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        closeTicketModal();
        showToast(`Ticket #${data.ticket.id} créé.`, 'success');
        if (state.currentView === 'dashboard') {
          await loadDashboard();
        } else if (state.currentView === 'tickets' || state.currentView === 'my-tickets') {
          await loadTickets();
        } else {
          await navigate('ticket-detail', { ticketId: data.ticket.id });
        }
      }
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        showError(els.ticketFormError, err.message);
      }
    } finally {
      els.ticketSubmit.disabled = false;
    }
  });

  els.dashboardRefreshBtn.addEventListener('click', loadDashboard);

  els.ticketsSearch.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(loadTickets, 250);
  });
  els.filterStatus.addEventListener('change', loadTickets);
  els.filterPriority.addEventListener('change', loadTickets);
  els.filterCategory.addEventListener('change', loadTickets);
  els.filterAssignee.addEventListener('change', loadTickets);
  els.filterSort.addEventListener('change', loadTickets);
  els.ticketsRefreshBtn.addEventListener('click', loadTickets);
  els.filtersResetBtn.addEventListener('click', () => {
    els.ticketsSearch.value = '';
    els.filterStatus.value = '';
    els.filterPriority.value = '';
    els.filterCategory.value = '';
    els.filterAssignee.value = '';
    els.filterSort.value = 'created_at:desc';
    loadTickets();
  });

  els.detailBackBtn.addEventListener('click', () => {
    navigate(state.previousListView || (isAdmin() ? 'tickets' : 'my-tickets'));
  });
  els.detailRefreshBtn.addEventListener('click', () => {
    if (state.currentTicket) loadTicketDetail(state.currentTicket.id);
  });
  els.detailEditBtn.addEventListener('click', () => {
    if (state.currentTicket) openEditTicketModal(state.currentTicket);
  });

  els.detailDeleteBtn.addEventListener('click', async () => {
    if (!state.currentTicket) return;
    const id = state.currentTicket.id;
    if (!window.confirm(`Supprimer définitivement le ticket #${id} ?`)) {
      return;
    }
    try {
      await apiRequest(`/api/tickets/${id}`, { method: 'DELETE' });
      showToast(`Ticket #${id} supprimé.`, 'success');
      await navigate(state.previousListView || 'tickets');
    } catch (err) {
      if (err.message !== 'Unauthorized') showToast(err.message, 'error');
    }
  });

  els.detailAdminForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.currentTicket) return;

    els.detailSaveBtn.disabled = true;
    els.detailSaveBtn.textContent = 'Enregistrement...';

    try {
      const assignedVal = els.detailAssigneeSelect.value;
      await apiRequest(`/api/tickets/${state.currentTicket.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: els.detailStatusSelect.value,
          priority: els.detailPrioritySelect.value,
          category: els.detailCategorySelect.value,
          assignedTo: assignedVal ? Number(assignedVal) : null,
        }),
      });
      showToast(`Ticket #${state.currentTicket.id} mis à jour.`, 'success');
      await loadTicketDetail(state.currentTicket.id);
    } catch (err) {
      if (err.message !== 'Unauthorized') showToast(err.message, 'error');
    } finally {
      els.detailSaveBtn.disabled = false;
      els.detailSaveBtn.textContent = 'Enregistrer';
    }
  });

  els.resolutionSubmitForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.currentTicket) return;

    els.resolutionError.textContent = '';
    const resolutionNote = els.resolutionNoteInput.value.trim();
    if (resolutionNote.length < 5) {
      els.resolutionError.textContent = 'Décrivez la résolution (min. 5 caractères).';
      return;
    }

    els.resolutionSubmitBtn.disabled = true;
    try {
      await apiRequest(`/api/tickets/${state.currentTicket.id}/resolution`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote }),
      });
      els.resolutionNoteInput.value = '';
      showToast('Résolution soumise pour validation administrateur.', 'success');
      await loadTicketDetail(state.currentTicket.id);
    } catch (err) {
      if (err.message !== 'Unauthorized') els.resolutionError.textContent = err.message;
    } finally {
      els.resolutionSubmitBtn.disabled = false;
    }
  });

  async function handleResolutionReview(decision) {
    if (!state.currentTicket) return;
    const reviewNote = els.reviewNoteInput.value.trim();
    if (decision === 'reject' && reviewNote.length < 3) {
      showToast('Un motif est obligatoire pour refuser la résolution.', 'error');
      return;
    }

    els.reviewApproveBtn.disabled = true;
    els.reviewRejectBtn.disabled = true;
    try {
      await apiRequest(`/api/tickets/${state.currentTicket.id}/resolution/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote: reviewNote || undefined }),
      });
      showToast(
        decision === 'approve' ? 'Résolution validée et ticket clôturé.' : 'Résolution refusée.',
        'success'
      );
      await loadTicketDetail(state.currentTicket.id);
    } catch (err) {
      if (err.message !== 'Unauthorized') showToast(err.message, 'error');
    } finally {
      els.reviewApproveBtn.disabled = false;
      els.reviewRejectBtn.disabled = false;
    }
  }

  els.reviewApproveBtn.addEventListener('click', () => handleResolutionReview('approve'));
  els.reviewRejectBtn.addEventListener('click', () => handleResolutionReview('reject'));

  els.commentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.currentTicket) return;

    els.commentError.textContent = '';
    const body = els.commentBody.value.trim();
    if (!body) {
      els.commentError.textContent = 'Veuillez saisir un commentaire.';
      return;
    }

    els.commentSubmit.disabled = true;
    try {
      await apiRequest(`/api/tickets/${state.currentTicket.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      els.commentBody.value = '';
      showToast('Commentaire publié.', 'success');
      await loadTicketDetail(state.currentTicket.id);
    } catch (err) {
      if (err.message !== 'Unauthorized') els.commentError.textContent = err.message;
    } finally {
      els.commentSubmit.disabled = false;
    }
  });

  els.usersSearch.addEventListener('input', () => {
    clearTimeout(state.userSearchTimer);
    state.userSearchTimer = setTimeout(loadUsers, 250);
  });
  els.usersFilterRole.addEventListener('change', loadUsers);

  els.createUserForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError(els.createUserError);
    els.createUserSubmit.disabled = true;

    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: els.newUserName.value.trim(),
          email: els.newUserEmail.value.trim(),
          role: els.newUserRole.value,
          password: els.newUserPassword.value,
          department: els.newUserDepartment.value.trim() || null,
          location: els.newUserLocation.value.trim() || null,
        }),
      });
      closeUserModal();
      showToast('Utilisateur créé.', 'success');
      await Promise.all([loadUsers(), loadAssignees()]);
    } catch (err) {
      if (err.message !== 'Unauthorized') showError(els.createUserError, err.message);
    } finally {
      els.createUserSubmit.disabled = false;
    }
  });

  els.profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError(els.profileError);
    els.profileSaveBtn.disabled = true;

    try {
      const data = await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: els.profileName.value.trim(),
          department: els.profileDepartment.value.trim() || null,
          phone: els.profilePhone.value.trim() || null,
          location: els.profileLocation.value.trim() || null,
        }),
      });
      state.user.fullName = data.profile.fullName;
      applyRoleVisibility();
      showToast('Profil enregistré.', 'success');
    } catch (err) {
      if (err.message !== 'Unauthorized') showError(els.profileError, err.message);
    } finally {
      els.profileSaveBtn.disabled = false;
    }
  });

  els.passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError(els.passwordError);
    els.passwordSaveBtn.disabled = true;

    try {
      await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: els.passwordCurrent.value,
          newPassword: els.passwordNew.value,
        }),
      });
      els.passwordForm.reset();
      showToast('Mot de passe mis à jour.', 'success');
    } catch (err) {
      if (err.message !== 'Unauthorized') showError(els.passwordError, err.message);
    } finally {
      els.passwordSaveBtn.disabled = false;
    }
  });

  els.systemRefreshBtn.addEventListener('click', loadSystemStatus);
  els.systemAutorefresh.addEventListener('change', () => {
    if (els.systemAutorefresh.checked && state.currentView === 'system-status') {
      startAutoRefresh();
    } else {
      stopAutoRefresh();
    }
  });

  els.activityFilterAction.addEventListener('change', loadActivityLogs);
  els.activityRefreshBtn.addEventListener('click', loadActivityLogs);

  /* ---------------- BOOTSTRAP ---------------- */
  async function enterPortal() {
    applyRoleVisibility();
    els.loginView.classList.add('hidden');
    els.appView.classList.remove('hidden');
    state.previousListView = isAdmin() ? 'tickets' : 'my-tickets';
    await loadAssignees();
    await navigate('dashboard');
  }

  async function bootstrap() {
    if (!state.token) return;

    try {
      const data = await apiRequest('/api/auth/me');
      state.user = data.user;
      await enterPortal();
    } catch (_err) {
      clearSession();
    }
  }

  bootstrap();
})();
