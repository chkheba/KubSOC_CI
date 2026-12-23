'use strict';

const { AppError } = require('../middleware/errorHandler');

const VALID_STATUSES = Object.freeze(['open', 'in_progress', 'resolved', 'closed']);
const VALID_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);

function parsePositiveId(rawId) {
  const str = String(rawId || '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'Identifiant de ticket invalide.', 'INVALID_ID');
  }
  return Number(str);
}

function createTicketService({ ticketRepository }) {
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

      if (user.role !== 'admin') {
        queryFilters.createdBy = user.id;
      }

      return ticketRepository.findAll(queryFilters);
    },

    async getTicketById(user, rawId) {
      const id = parsePositiveId(rawId);
      const ticket = await ticketRepository.findById(id);

      if (!ticket) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      if (user.role !== 'admin' && ticket.createdBy !== user.id) {
        throw new AppError(403, 'Accès refusé à ce ticket.', 'FORBIDDEN');
      }

      return ticket;
    },

    async createTicket(user, payload = {}) {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      const description = typeof payload.description === 'string' ? payload.description.trim() : '';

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

      return ticketRepository.create({
        title,
        description,
        createdBy: user.id,
      });
    },

    async updateTicket(user, rawId, payload = {}) {
      if (user.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }

      const id = parsePositiveId(rawId);
      const updates = {};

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

      if (Object.keys(updates).length === 0) {
        throw new AppError(
          400,
          'Au moins un champ à modifier (status ou priority) est requis.',
          'EMPTY_UPDATE'
        );
      }

      const updated = await ticketRepository.update(id, updates);
      if (!updated) {
        throw new AppError(404, 'Ticket introuvable.', 'NOT_FOUND');
      }

      return { ticket: updated, changes: updates };
    },
  };
}

module.exports = {
  createTicketService,
  VALID_STATUSES,
  VALID_PRIORITIES,
  parsePositiveId,
};
