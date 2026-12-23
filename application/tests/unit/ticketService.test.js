'use strict';

const { createTicketService } = require('../../src/services/ticketService');

describe('TicketService (3 roles, workflow, sorting, controlled edits)', () => {
  const regularUser = { id: 5, email: 'alice@kubesoc.local', role: 'user' };
  const techUser = { id: 3, email: 'tech@kubesoc.local', fullName: 'Nadia Cherif', role: 'technician' };
  const adminUser = { id: 1, email: 'admin@kubesoc.local', fullName: 'Admin KubeSOC', role: 'admin' };

  test('scopes listTickets by role (user -> createdBy, technician -> mineUserId, admin -> global)', async () => {
    const ticketRepository = { findAll: jest.fn().mockResolvedValue([]) };
    const service = createTicketService({ ticketRepository });

    await service.listTickets(regularUser, { status: 'open', category: 'network' });
    expect(ticketRepository.findAll).toHaveBeenLastCalledWith({
      status: 'open',
      category: 'network',
      createdBy: 5,
    });

    await service.listTickets(techUser, { sortBy: 'priority', sortDir: 'desc' });
    expect(ticketRepository.findAll).toHaveBeenLastCalledWith({
      sortBy: 'priority',
      sortDir: 'desc',
      mineUserId: 3,
    });

    await service.listTickets(adminUser, { assignedTo: 'unassigned', search: 'jenkins' });
    expect(ticketRepository.findAll).toHaveBeenLastCalledWith({
      assignedTo: 'unassigned',
      search: 'jenkins',
    });
  });

  test('defaults category to other and supports optional location/equipment', async () => {
    const ticketRepository = {
      create: jest.fn().mockResolvedValue({
        id: 10,
        title: 'Incident réseau',
        status: 'open',
        priority: 'medium',
        category: 'other',
        location: null,
        equipment: null,
      }),
      addHistory: jest.fn().mockResolvedValue(),
    };
    const service = createTicketService({ ticketRepository });

    const created = await service.createTicket(regularUser, {
      title: 'Incident réseau',
      description: 'Perte intermittente sur le VLAN interne.',
    });

    expect(ticketRepository.create).toHaveBeenCalledWith({
      title: 'Incident réseau',
      description: 'Perte intermittente sur le VLAN interne.',
      category: 'other',
      location: null,
      equipment: null,
      createdBy: 5,
    });
    expect(created.category).toBe('other');
  });

  test('blocks user from modifying status/priority/assignment and locks non-open tickets', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({ id: 1, createdBy: 5, status: 'in_progress' }),
      update: jest.fn(),
    };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.updateTicket(regularUser, '1', { status: 'resolved' })
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateTicket(regularUser, '1', { title: 'Nouveau titre' })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test('enforces technician status transitions and blocks direct close/resolve via PATCH', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 2,
        createdBy: 5,
        assignedTo: 3,
        status: 'assigned',
      }),
      update: jest.fn().mockResolvedValue({
        id: 2,
        title: 'Incident',
        status: 'in_progress',
      }),
      addHistory: jest.fn().mockResolvedValue(),
    };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.updateTicket(techUser, '2', { status: 'closed' })
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateTicket(techUser, '2', { priority: 'critical' })
    ).rejects.toMatchObject({ statusCode: 403 });

    const res = await service.updateTicket(techUser, '2', { status: 'in_progress' });
    expect(res.ticket.status).toBe('in_progress');
  });

  test('rejects assigning a ticket to a regular user account', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({ id: 1, status: 'open', assignedTo: null }),
      update: jest.fn(),
    };
    const userRepository = {
      findById: jest.fn().mockResolvedValue({ id: 5, role: 'user', isActive: true }),
    };
    const service = createTicketService({ ticketRepository, userRepository });

    await expect(
      service.updateTicket(adminUser, '1', { assignedTo: 5 })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test('auto-transitions open -> assigned when admin assigns a technician', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 1,
        title: 'Panne switch',
        createdBy: 5,
        status: 'open',
        priority: 'medium',
        category: 'network',
        assignedTo: null,
      }),
      update: jest.fn().mockResolvedValue({
        id: 1,
        title: 'Panne switch',
        status: 'assigned',
        assignedTo: 3,
        assigneeName: 'Nadia Cherif',
      }),
      addHistory: jest.fn().mockResolvedValue(),
    };
    const userRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 3,
        role: 'technician',
        isActive: true,
        fullName: 'Nadia Cherif',
      }),
    };
    const notificationService = { notifyMany: jest.fn().mockResolvedValue([]) };
    const service = createTicketService({ ticketRepository, userRepository, notificationService });

    const res = await service.updateTicket(adminUser, '1', { assignedTo: 3 });
    expect(ticketRepository.update).toHaveBeenCalledWith(1, {
      assignedTo: 3,
      status: 'assigned',
    });
    expect(res.ticket.status).toBe('assigned');
    expect(notificationService.notifyMany).toHaveBeenCalledTimes(1);
  });

  test('resolution submission & admin review enforce roles and reviewNote on reject', async () => {
    const ticketRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 4,
        title: 'Certificat TLS',
        createdBy: 5,
        assignedTo: 3,
        status: 'in_progress',
        resolutionStatus: 'pending_validation',
        resolutionSubmittedBy: 3,
      }),
      update: jest.fn().mockResolvedValue({
        id: 4,
        title: 'Certificat TLS',
        status: 'in_progress',
        resolutionStatus: 'rejected',
      }),
      addHistory: jest.fn().mockResolvedValue(),
    };
    const service = createTicketService({ ticketRepository });

    await expect(
      service.submitResolution(regularUser, '4', { resolutionNote: 'Done by user' })
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.reviewResolution(techUser, '4', { decision: 'approve' })
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.reviewResolution(adminUser, '4', { decision: 'reject', reviewNote: '' })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(service.deleteTicket(techUser, '4')).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
