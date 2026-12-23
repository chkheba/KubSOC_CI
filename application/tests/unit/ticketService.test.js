'use strict';

const { createTicketService } = require('../../src/services/ticketService');

describe('TicketService', () => {
  const regularUser = { id: 2, email: 'alice@kubesoc.local', role: 'user' };
  const adminUser = { id: 1, email: 'admin@kubesoc.local', role: 'admin' };

  test('scopes listTickets to createdBy for regular users', async () => {
    const ticketRepository = { findAll: jest.fn().mockResolvedValue([]) };
    const service = createTicketService({ ticketRepository });

    await service.listTickets(regularUser, { status: 'open' });
    expect(ticketRepository.findAll).toHaveBeenCalledWith({
      status: 'open',
      createdBy: 2,
    });
  });

  test('allows admin to list all tickets without createdBy restriction', async () => {
    const ticketRepository = { findAll: jest.fn().mockResolvedValue([]) };
    const service = createTicketService({ ticketRepository });

    await service.listTickets(adminUser, { priority: 'critical' });
    expect(ticketRepository.findAll).toHaveBeenCalledWith({
      priority: 'critical',
    });
  });

  test('denies regular user from reading another user ticket', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({ id: 5, createdBy: 3 }),
    };
    const service = createTicketService({ ticketRepository });

    await expect(service.getTicketById(regularUser, '5')).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  test('validates title and description on createTicket', async () => {
    const ticketRepository = { create: jest.fn() };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.createTicket(regularUser, { title: 'ab', description: 'Valid description' })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      service.createTicket(regularUser, { title: 'Valid title', description: '1234' })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test('blocks non-admin from updating status or priority', async () => {
    const ticketRepository = { update: jest.fn() };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.updateTicket(regularUser, '1', { status: 'resolved' })
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test('allows admin to update status and priority with validation', async () => {
    const ticketRepository = {
      update: jest.fn().mockResolvedValue({
        id: 1,
        status: 'resolved',
        priority: 'high',
      }),
    };
    const service = createTicketService({ ticketRepository });

    const result = await service.updateTicket(adminUser, '1', {
      status: 'resolved',
      priority: 'high',
    });

    expect(ticketRepository.update).toHaveBeenCalledWith(1, {
      status: 'resolved',
      priority: 'high',
    });
    expect(result.ticket.status).toBe('resolved');
  });

  test('rejects invalid status or empty update payload', async () => {
    const ticketRepository = { update: jest.fn() };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.updateTicket(adminUser, '1', { status: 'invalid_state' })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(service.updateTicket(adminUser, '1', {})).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
