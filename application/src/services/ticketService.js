'use strict';

const { AppError } = require('../middleware/errorHandler');

const VALID_STATUSES = Object.freeze([
  'open',
  'assigned',
  'in_progress',
  'pending',
  'resolved',
  'closed',
]);
const VALID_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);
const VALID_CATEGORIES = Object.freeze(['network', 'software', 'hardware', 'access', 'other']);
const VALID_RESOLUTION_STATUSES = Object.freeze([
  'none',
  'pending_validation',
  'approved',
  'rejected',
]);
const VALID_SORT_FIELDS = Object.freeze(['created_at', 'updated_at', 'priority', 'status', 'id']);
const VALID_SORT_DIRS = Object.freeze(['asc', 'desc']);

const TECHNICIAN_TRANSITIONS = Object.freeze({
  assigned: ['in_progress', 'pending'],
  in_progress: ['pending', 'assigned'],
  pending: ['in_progress'],
});

function parsePositiveId(rawId, label = 'Identifiant de ticket invalide.') {
  const str = String(rawId || '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, label, 'INVALID_ID');
  }
  return Number(str);
}

function cleanOptionalText(value, maxLen, label) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError(400, `${label} invalide.`, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new AppError(400, `${label} ne peut pas dépasser ${maxLen} caractères.`, 'VALIDATION_ERROR');
  }
  return trimmed || null;
}

function canAccessTicket(user, ticket) {
  if (user.role === 'admin') return true;
  if (user.role === 'technician') {
    return ticket.assignedTo === user.id || ticket.createdBy === user.id;
  }
  return ticket.createdBy === user.id;
}

function createTicketService({
  ticketRepository,
  userRepository = null,
  activityLogRepository = null,
  notificationService = null,
}) {
  async function recordHistory(entry) {
    if (typeof ticketRepository.addHistory === 'function') {
      await ticketRepository.addHistory(entry);
    }
  }

  async function recordActivity(entry) {
    if (activityLogRepository && typeof activityLogRepository.create === 'function') {
      await activityLogRepository.create(entry);
    }
  }

  async function sendNotifications(entries) {
    if (notificationService && typeof notificationService.notifyMany === 'function') {
      await notificationService.notifyMany(entries);
    }
  }

  return {
    async listTickets(user, filters = {}) {
      const queryFilters = {};

      if (filters.status) {
        if (!VALID_STATUSES.includes(filters.status)) {
          throw new AppError(400, 'Filtre de statut invalide.', 'INVALID_STATUS');
        }
        queryFilters.status = filters.status;
      }

      if (filters.priority) {
        if (!VALID_PRIORITIES.includes(filters.priority)) {
          throw new AppError(400, 'Filtre de priorité invalide.', 'INVALID_PRIORITY');
        }
        queryFilters.priority = filters.priority;
      }

      if (filters.category) {
        if (!VALID_CATEGORIES.includes(filters.category)) {
          throw new AppError(400, 'Filtre de catégorie invalide.', 'INVALID_CATEGORY');
        }
        queryFilters.category = filters.category;
      }

      if (filters.resolutionStatus) {
        if (!VALID_RESOLUTION_STATUSES.includes(filters.resolutionStatus)) {
          throw new AppError(
            400,
            'Filtre de statut de résolution invalide.',
            'INVALID_RESOLUTION_STATUS'
          );
        }
        queryFilters.resolutionStatus = filters.resolutionStatus;
      }

      if (filters.sortBy) {
        if (!VALID_SORT_FIELDS.includes(filters.sortBy)) {
          throw new AppError(400, 'Critère de tri invalide.', 'INVALID_SORT');
        }
        queryFilters.sortBy = filters.sortBy;
      }

      if (filters.sortDir) {
        const dir = String(filters.sortDir).toLowerCase();
        if (!VALID_SORT_DIRS.includes(dir)) {
          throw new AppError(400, 'Ordre de tri invalide.', 'INVALID_SORT_DIR');
        }
        queryFilters.sortDir = dir;
      }

      if (filters.search && typeof filters.search === 'string' && filters.search.trim()) {
        queryFilters.search = filters.search.trim().slice(0, 120);
      }

      if (user.role === 'user') {
        queryFilters.createdBy = user.id;
      } else if (user.role === 'technician') {
        queryFilters.mineUserId = user.id;
      } else {
        if (filters.scope === 'mine') {
          queryFilters.mineUserId = user.id;
        }
        if (filters.assignedTo === 'unassigned') {
          queryFilters.assignedTo = 'unassigned';
        } else if (filters.assignedTo) {
          queryFilters.assignedTo = parsePositiveId(
            filters.assignedTo,
            'Filtre d’assignation invalide.'
          );
        }
      }

      return ticketRepository.findAll(queryFilters);
    },

    async getTicketById(user, rawId) {
      const id = parsePositiveId(rawId);
      const ticket = await ticketRepository.findById(id);

      if (!ticket) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      if (!canAccessTicket(user, ticket)) {
        throw new AppError(403, 'Accès refusé à ce ticket.', 'FORBIDDEN');
      }

      return ticket;
    },

    async getTicketDetails(user, rawId) {
      const ticket = await this.getTicketById(user, rawId);
      const [comments, history] = await Promise.all([
        typeof ticketRepository.findCommentsByTicketId === 'function'
          ? ticketRepository.findCommentsByTicketId(ticket.id)
          : [],
        typeof ticketRepository.findHistoryByTicketId === 'function'
          ? ticketRepository.findHistoryByTicketId(ticket.id)
          : [],
      ]);
      return { ticket, comments, history };
    },

    async createTicket(user, payload = {}) {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      const description = typeof payload.description === 'string' ? payload.description.trim() : '';
      const category =
        payload.category === undefined || payload.category === '' ? 'other' : payload.category;

      if (title.length < 3 || title.length > 200) {
        throw new AppError(
          400,
          'Le titre doit contenir entre 3 et 200 caractères.',
          'INVALID_TITLE'
        );
      }

      if (description.length < 5 || description.length > 4000) {
        throw new AppError(
          400,
          'La description doit contenir entre 5 et 4000 caractères.',
          'INVALID_DESCRIPTION'
        );
      }

      if (!VALID_CATEGORIES.includes(category)) {
        throw new AppError(
          400,
          `Catégorie invalide. Valeurs autorisées : ${VALID_CATEGORIES.join(', ')}.`,
          'INVALID_CATEGORY'
        );
      }

      const location = cleanOptionalText(payload.location, 150, 'Localisation');
      const equipment = cleanOptionalText(payload.equipment, 150, 'Équipement');

      const ticket = await ticketRepository.create({
        title,
        description,
        category,
        location: location ?? null,
        equipment: equipment ?? null,
        createdBy: user.id,
      });

      await recordHistory({
        ticketId: ticket.id,
        actorId: user.id,
        action: 'created',
        fieldName: null,
        oldValue: null,
        newValue: `${ticket.status} / ${ticket.priority} / ${ticket.category || category}`,
      });

      if (user.role === 'admin') {
        await recordActivity({
          actorId: user.id,
          action: 'ticket_created',
          entityType: 'ticket',
          entityId: ticket.id,
          summary: `Ticket #${ticket.id} créé : ${ticket.title}`,
          details: { category: ticket.category || category },
        });
      }

      return ticket;
    },

    async updateTicket(user, rawId, payload = {}) {
      const id = parsePositiveId(rawId);

      // Reject forbidden field attempts before revealing resource existence
      if (
        user.role === 'user' &&
        (payload.status !== undefined ||
          payload.priority !== undefined ||
          Object.prototype.hasOwnProperty.call(payload, 'assignedTo'))
      ) {
        throw new AppError(
          403,
          'Accès refusé : vous ne pouvez pas modifier le statut, la priorité ou l’assignation.',
          'FORBIDDEN'
        );
      }

      if (
        user.role === 'technician' &&
        (payload.priority !== undefined ||
          Object.prototype.hasOwnProperty.call(payload, 'assignedTo'))
      ) {
        throw new AppError(
          403,
          'Accès refusé : seuls les administrateurs peuvent modifier la priorité ou l’assignation.',
          'FORBIDDEN'
        );
      }

      const existing =
        typeof ticketRepository.findById === 'function'
          ? await ticketRepository.findById(id)
          : null;

      if (user.role !== 'admin' && !existing) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      if (existing && !canAccessTicket(user, existing)) {
        throw new AppError(403, 'Accès refusé à ce ticket.', 'FORBIDDEN');
      }

      const updates = {};

      // Enforce state-dependent role permissions
      if (user.role === 'user') {
        if (existing.status !== 'open') {
          throw new AppError(
            400,
            'Un ticket déjà pris en charge ne peut plus être modifié par son demandeur.',
            'TICKET_LOCKED'
          );
        }
      } else if (user.role === 'technician') {
        const isAssignedToTech = existing.assignedTo === user.id;
        const isOwnOpenTicket = existing.createdBy === user.id && existing.status === 'open';

        if (
          (payload.title !== undefined ||
            payload.description !== undefined ||
            payload.category !== undefined) &&
          !isOwnOpenTicket
        ) {
          throw new AppError(
            403,
            'Accès refusé : modification de contenu réservée à l’administrateur.',
            'FORBIDDEN'
          );
        }

        if (payload.status !== undefined) {
          if (!isAssignedToTech) {
            throw new AppError(
              403,
              'Accès refusé : seul le technicien assigné peut changer le statut.',
              'FORBIDDEN'
            );
          }
          if (payload.status === 'resolved' || payload.status === 'closed') {
            throw new AppError(
              403,
              'Pour résoudre un ticket, soumettez une résolution pour validation administrateur.',
              'RESOLUTION_WORKFLOW_REQUIRED'
            );
          }
          const allowedNext = TECHNICIAN_TRANSITIONS[existing.status] || [];
          if (payload.status !== existing.status && !allowedNext.includes(payload.status)) {
            throw new AppError(
              400,
              `Transition de statut non autorisée pour un technicien (${existing.status} → ${payload.status}).`,
              'INVALID_TRANSITION'
            );
          }
        }
      }

      // Field validations
      if (payload.title !== undefined) {
        const title = typeof payload.title === 'string' ? payload.title.trim() : '';
        if (title.length < 3 || title.length > 200) {
          throw new AppError(
            400,
            'Le titre doit contenir entre 3 et 200 caractères.',
            'INVALID_TITLE'
          );
        }
        updates.title = title;
      }

      if (payload.description !== undefined) {
        const description =
          typeof payload.description === 'string' ? payload.description.trim() : '';
        if (description.length < 5 || description.length > 4000) {
          throw new AppError(
            400,
            'La description doit contenir entre 5 et 4000 caractères.',
            'INVALID_DESCRIPTION'
          );
        }
        updates.description = description;
      }

      if (payload.status !== undefined) {
        if (!VALID_STATUSES.includes(payload.status)) {
          throw new AppError(
            400,
            `Statut invalide. Valeurs autorisées : ${VALID_STATUSES.join(', ')}.`,
            'INVALID_STATUS'
          );
        }
        updates.status = payload.status;
      }

      if (payload.priority !== undefined) {
        if (!VALID_PRIORITIES.includes(payload.priority)) {
          throw new AppError(
            400,
            `Priorité invalide. Valeurs autorisées : ${VALID_PRIORITIES.join(', ')}.`,
            'INVALID_PRIORITY'
          );
        }
        updates.priority = payload.priority;
      }

      if (payload.category !== undefined) {
        if (!VALID_CATEGORIES.includes(payload.category)) {
          throw new AppError(
            400,
            `Catégorie invalide. Valeurs autorisées : ${VALID_CATEGORIES.join(', ')}.`,
            'INVALID_CATEGORY'
          );
        }
        updates.category = payload.category;
      }

      if (payload.location !== undefined) {
        updates.location = cleanOptionalText(payload.location, 150, 'Localisation');
      }

      if (payload.equipment !== undefined) {
        updates.equipment = cleanOptionalText(payload.equipment, 150, 'Équipement');
      }

      let assigneeUser = null;
      if (Object.prototype.hasOwnProperty.call(payload, 'assignedTo')) {
        if (payload.assignedTo === null || payload.assignedTo === '') {
          updates.assignedTo = null;
        } else {
          const assigneeId = parsePositiveId(
            payload.assignedTo,
            'Identifiant du technicien invalide.'
          );
          if (userRepository) {
            assigneeUser = await userRepository.findById(assigneeId);
            if (
              !assigneeUser ||
              assigneeUser.isActive === false ||
              (assigneeUser.role !== 'technician' && assigneeUser.role !== 'admin')
            ) {
              throw new AppError(
                400,
                'Le ticket doit être assigné à un technicien ou administrateur actif.',
                'INVALID_ASSIGNEE'
              );
            }
          }
          updates.assignedTo = assigneeId;
        }
      }

      // Automatic lifecycle transitions on assignment (admin)
      if (user.role === 'admin' && existing) {
        const effectiveAssignee = Object.prototype.hasOwnProperty.call(updates, 'assignedTo')
          ? updates.assignedTo
          : existing.assignedTo;

        if (updates.status === 'assigned' && !effectiveAssignee) {
          throw new AppError(
            400,
            'Un technicien doit être affecté pour passer le ticket au statut assigned.',
            'ASSIGNEE_REQUIRED'
          );
        }

        if (
          updates.status === undefined &&
          Object.prototype.hasOwnProperty.call(updates, 'assignedTo')
        ) {
          if (updates.assignedTo && existing.status === 'open') {
            updates.status = 'assigned';
          } else if (updates.assignedTo === null && existing.status === 'assigned') {
            updates.status = 'open';
          }
        }
      }

      if (Object.keys(updates).length === 0) {
        throw new AppError(400, 'Aucune modification fournie.', 'EMPTY_UPDATE');
      }

      const updated = await ticketRepository.update(id, updates);
      if (!updated) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      const summaryParts = [];
      const notifications = [];
      let primaryActivityAction = 'ticket_updated';

      if (existing) {
        if (updates.title !== undefined && updates.title !== existing.title) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'edited',
            fieldName: 'title',
            oldValue: existing.title,
            newValue: updates.title,
          });
          summaryParts.push('titre modifié');
        }

        if (updates.description !== undefined && updates.description !== existing.description) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'edited',
            fieldName: 'description',
            oldValue: null,
            newValue: 'Description mise à jour',
          });
          summaryParts.push('description modifiée');
        }

        if (updates.status !== undefined && updates.status !== existing.status) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'status_changed',
            fieldName: 'status',
            oldValue: existing.status,
            newValue: updates.status,
          });
          summaryParts.push(`statut ${existing.status} → ${updates.status}`);

          if (existing.createdBy !== user.id) {
            notifications.push({
              userId: existing.createdBy,
              type: 'status_changed',
              title: `Ticket #${id} : statut mis à jour`,
              message: `Le statut du ticket « ${updated.title} » est passé à ${updates.status}.`,
              ticketId: id,
            });
          }
        }

        if (updates.priority !== undefined && updates.priority !== existing.priority) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'priority_changed',
            fieldName: 'priority',
            oldValue: existing.priority,
            newValue: updates.priority,
          });
          summaryParts.push(`priorité ${existing.priority} → ${updates.priority}`);
        }

        if (updates.category !== undefined && updates.category !== existing.category) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'category_changed',
            fieldName: 'category',
            oldValue: existing.category,
            newValue: updates.category,
          });
          summaryParts.push(`catégorie ${existing.category} → ${updates.category}`);
        }

        if (updates.location !== undefined && updates.location !== existing.location) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'edited',
            fieldName: 'location',
            oldValue: existing.location || '—',
            newValue: updates.location || '—',
          });
          summaryParts.push('localisation modifiée');
        }

        if (updates.equipment !== undefined && updates.equipment !== existing.equipment) {
          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: 'edited',
            fieldName: 'equipment',
            oldValue: existing.equipment || '—',
            newValue: updates.equipment || '—',
          });
          summaryParts.push('équipement modifié');
        }

        if (
          Object.prototype.hasOwnProperty.call(updates, 'assignedTo') &&
          updates.assignedTo !== existing.assignedTo
        ) {
          const oldAssignee = existing.assigneeName || 'Non assigné';
          const newAssignee = updates.assignedTo
            ? assigneeUser?.fullName ||
              assigneeUser?.full_name ||
              updated.assigneeName ||
              `#${updates.assignedTo}`
            : 'Non assigné';

          await recordHistory({
            ticketId: id,
            actorId: user.id,
            action: updates.assignedTo ? 'assigned' : 'unassigned',
            fieldName: 'assigned_to',
            oldValue: oldAssignee,
            newValue: newAssignee,
          });
          summaryParts.push(updates.assignedTo ? `assigné à ${newAssignee}` : 'désassigné');

          if (updates.assignedTo && updates.assignedTo !== user.id) {
            notifications.push({
              userId: updates.assignedTo,
              type: 'ticket_assigned',
              title: `Ticket #${id} assigné`,
              message: `Le ticket « ${updated.title} » vous a été affecté.`,
              ticketId: id,
            });
          }

          if (summaryParts.length === 1) {
            primaryActivityAction = 'ticket_assigned';
          }
        }
      }

      if (summaryParts.length > 0 && user.role === 'admin') {
        await recordActivity({
          actorId: user.id,
          action: primaryActivityAction,
          entityType: 'ticket',
          entityId: id,
          summary: `Ticket #${id} mis à jour : ${summaryParts.join(', ')}`,
          details: updates,
        });
      }

      await sendNotifications(notifications);

      return { ticket: updated, changes: updates };
    },

    async submitResolution(user, rawId, payload = {}) {
      if (user.role !== 'technician' && user.role !== 'admin') {
        throw new AppError(
          403,
          'Accès refusé : seuls les techniciens assignés peuvent soumettre une résolution.',
          'FORBIDDEN'
        );
      }

      const id = parsePositiveId(rawId);
      const existing = await ticketRepository.findById(id);
      if (!existing) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      if (user.role === 'technician' && existing.assignedTo !== user.id) {
        throw new AppError(
          403,
          'Accès refusé : vous devez être assigné à ce ticket pour soumettre une résolution.',
          'FORBIDDEN'
        );
      }

      if (!['assigned', 'in_progress', 'pending'].includes(existing.status)) {
        throw new AppError(
          400,
          `Impossible de soumettre une résolution lorsque le ticket est au statut ${existing.status}.`,
          'INVALID_RESOLUTION_STATE'
        );
      }

      const resolutionNote =
        typeof payload.resolutionNote === 'string' ? payload.resolutionNote.trim() : '';
      if (resolutionNote.length < 5 || resolutionNote.length > 2000) {
        throw new AppError(
          400,
          'Le compte-rendu de résolution doit contenir entre 5 et 2000 caractères.',
          'INVALID_RESOLUTION_NOTE'
        );
      }

      const updated = await ticketRepository.update(id, {
        status: 'resolved',
        resolutionStatus: 'pending_validation',
        resolutionNote,
        resolutionSubmittedBy: user.id,
        resolutionSubmittedAt: new Date().toISOString(),
        resolutionReviewedBy: null,
        resolutionReviewedAt: null,
        resolutionReviewNote: null,
      });

      await recordHistory({
        ticketId: id,
        actorId: user.id,
        action: 'resolution_submitted',
        fieldName: 'resolution_status',
        oldValue: existing.status,
        newValue: 'pending_validation',
      });

      await recordActivity({
        actorId: user.id,
        action: 'resolution_submitted',
        entityType: 'ticket',
        entityId: id,
        summary: `Résolution soumise sur le ticket #${id} par ${user.fullName || user.email}`,
        details: { previousStatus: existing.status },
      });

      const notifications = [];
      if (userRepository && typeof userRepository.findAdmins === 'function') {
        const admins = await userRepository.findAdmins();
        for (const admin of admins) {
          if (admin.id !== user.id) {
            notifications.push({
              userId: admin.id,
              type: 'resolution_submitted',
              title: `Validation requise : Ticket #${id}`,
              message: `${user.fullName || user.email} a soumis une résolution pour « ${
                updated.title
              } ».`,
              ticketId: id,
            });
          }
        }
      }
      await sendNotifications(notifications);

      return updated;
    },

    async reviewResolution(user, rawId, payload = {}) {
      if (user.role !== 'admin') {
        throw new AppError(
          403,
          'Accès refusé : seul un administrateur peut valider ou refuser une résolution.',
          'FORBIDDEN'
        );
      }

      const id = parsePositiveId(rawId);
      const existing = await ticketRepository.findById(id);
      if (!existing) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      if (existing.resolutionStatus !== 'pending_validation') {
        throw new AppError(
          400,
          'Aucune résolution en attente de validation pour ce ticket.',
          'NO_PENDING_RESOLUTION'
        );
      }

      const decision = typeof payload.decision === 'string' ? payload.decision.trim() : '';
      if (decision !== 'approve' && decision !== 'reject') {
        throw new AppError(
          400,
          'Décision invalide. Valeurs autorisées : approve ou reject.',
          'INVALID_DECISION'
        );
      }

      const reviewNote = cleanOptionalText(payload.reviewNote, 1000, 'Motif de révision') ?? null;
      if (decision === 'reject' && (!reviewNote || reviewNote.length < 3)) {
        throw new AppError(
          400,
          'Un motif (min. 3 caractères) est requis en cas de refus de résolution.',
          'REVIEW_NOTE_REQUIRED'
        );
      }

      const isApproved = decision === 'approve';
      const nextStatus = isApproved ? 'closed' : 'in_progress';
      const nextResStatus = isApproved ? 'approved' : 'rejected';

      const updated = await ticketRepository.update(id, {
        status: nextStatus,
        resolutionStatus: nextResStatus,
        resolutionReviewedBy: user.id,
        resolutionReviewedAt: new Date().toISOString(),
        resolutionReviewNote: reviewNote,
      });

      const actionName = isApproved ? 'resolution_approved' : 'resolution_rejected';

      await recordHistory({
        ticketId: id,
        actorId: user.id,
        action: actionName,
        fieldName: 'resolution_status',
        oldValue: 'pending_validation',
        newValue: nextResStatus,
      });

      await recordHistory({
        ticketId: id,
        actorId: user.id,
        action: 'status_changed',
        fieldName: 'status',
        oldValue: existing.status,
        newValue: nextStatus,
      });

      await recordActivity({
        actorId: user.id,
        action: actionName,
        entityType: 'ticket',
        entityId: id,
        summary: isApproved
          ? `Résolution validée et ticket #${id} clôturé`
          : `Résolution refusée sur le ticket #${id} : ${reviewNote}`,
        details: { decision, reviewNote },
      });

      const notifications = [];
      const techRecipient = existing.resolutionSubmittedBy || existing.assignedTo;
      if (techRecipient && techRecipient !== user.id) {
        notifications.push({
          userId: techRecipient,
          type: actionName,
          title: isApproved
            ? `Résolution approuvée : Ticket #${id}`
            : `Résolution refusée : Ticket #${id}`,
          message: isApproved
            ? `Votre résolution pour « ${updated.title} » a été validée.`
            : `Votre résolution pour « ${updated.title} » a été refusée : ${reviewNote}`,
          ticketId: id,
        });
      }
      if (isApproved && existing.createdBy !== user.id && existing.createdBy !== techRecipient) {
        notifications.push({
          userId: existing.createdBy,
          type: 'resolution_approved',
          title: `Ticket #${id} résolu et clôturé`,
          message: `Votre incident « ${updated.title} » a été résolu et validé.`,
          ticketId: id,
        });
      }
      await sendNotifications(notifications);

      return updated;
    },

    async deleteTicket(user, rawId) {
      if (user.role !== 'admin') {
        throw new AppError(
          403,
          'Accès refusé : seul un administrateur peut supprimer un ticket.',
          'FORBIDDEN'
        );
      }

      const id = parsePositiveId(rawId);
      const existing = await ticketRepository.findById(id);
      if (!existing) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      await ticketRepository.deleteById(id);

      await recordActivity({
        actorId: user.id,
        action: 'ticket_deleted',
        entityType: 'ticket',
        entityId: id,
        summary: `Ticket #${id} supprimé : ${existing.title}`,
        details: { status: existing.status, priority: existing.priority },
      });

      return { deletedId: id, title: existing.title };
    },

    async addComment(user, rawId, payload = {}) {
      const body = typeof payload.body === 'string' ? payload.body.trim() : '';
      if (body.length < 1 || body.length > 2000) {
        throw new AppError(
          400,
          'Le commentaire doit contenir entre 1 et 2000 caractères.',
          'INVALID_COMMENT'
        );
      }

      const ticket = await this.getTicketById(user, rawId);
      const comment = await ticketRepository.addComment({
        ticketId: ticket.id,
        authorId: user.id,
        body,
      });

      await recordHistory({
        ticketId: ticket.id,
        actorId: user.id,
        action: 'comment_added',
        fieldName: 'comment',
        oldValue: null,
        newValue: body.length > 100 ? `${body.slice(0, 97)}...` : body,
      });

      if (user.role === 'admin') {
        await recordActivity({
          actorId: user.id,
          action: 'ticket_commented',
          entityType: 'ticket',
          entityId: ticket.id,
          summary: `Commentaire ajouté sur le ticket #${ticket.id}`,
          details: { commentId: comment.id },
        });
      }

      const notifications = [];
      if (ticket.createdBy !== user.id) {
        notifications.push({
          userId: ticket.createdBy,
          type: 'ticket_commented',
          title: `Nouveau commentaire sur le ticket #${ticket.id}`,
          message: `${user.fullName || user.email} a commenté « ${ticket.title} ».`,
          ticketId: ticket.id,
        });
      }
      if (ticket.assignedTo && ticket.assignedTo !== user.id) {
        notifications.push({
          userId: ticket.assignedTo,
          type: 'ticket_commented',
          title: `Nouveau commentaire sur le ticket #${ticket.id}`,
          message: `${user.fullName || user.email} a commenté « ${ticket.title} ».`,
          ticketId: ticket.id,
        });
      }
      await sendNotifications(notifications);

      return comment;
    },

    async getDashboardStats(user) {
      const scope =
        user.role === 'admin'
          ? { userId: user.id }
          : user.role === 'technician'
            ? { mineUserId: user.id, userId: user.id }
            : { createdBy: user.id, userId: user.id };

      const stats = await ticketRepository.getDashboardStats(scope);
      return {
        role: user.role,
        ...stats,
      };
    },

    async listAdmins(user) {
      if (user.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }
      if (!userRepository) return [];
      return userRepository.findAdmins();
    },

    async listTechnicians(user) {
      if (user.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }
      if (!userRepository) return [];
      return userRepository.findTechnicians();
    },

    async listAssignees(user) {
      if (user.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }
      if (!userRepository) return [];
      return userRepository.findAssignees();
    },
  };
}

module.exports = {
  createTicketService,
  VALID_STATUSES,
  VALID_PRIORITIES,
  VALID_CATEGORIES,
  VALID_RESOLUTION_STATUSES,
  VALID_SORT_FIELDS,
  VALID_SORT_DIRS,
  TECHNICIAN_TRANSITIONS,
  parsePositiveId,
};
