import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { OperationsEventReferenceReader } from '@prism/contexts/event-lifecycle/operations-reference';
import { EventLiveOpsCommandService } from './event-live-ops-command.service';

function coordinatorActor() {
  return {
    id: 'usr_coord',
    role: OpsUserRole.Coordinator,
    name: 'Marco Santos',
    email: 'marco@pmcm.test',
    coordinatorId: 'coord_marco',
    explicit: true,
  };
}

function pmcmAdminActor() {
  return {
    id: 'usr_pmcm',
    role: OpsUserRole.PmcmAdmin,
    name: 'Ms. Mys',
    email: 'mys@pmcm.test',
    explicit: true,
  };
}

// mapCoordinatorAssignmentForEventDay reads attendance/replacement fields straight off
// this row, so the stub must resolve a realistic assignment rather than undefined.
function coordinatorAssignmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'coord_asg_ayala_marco',
    eventId: 'evt_sample_ayala',
    coordinatorId: 'coord_marco',
    coordinatorName: 'Marco Santos',
    role: 'Registration Staff',
    status: 'acknowledged',
    attendanceStatus: 'present',
    attendanceMarkedAt: new Date('2026-09-02T00:00:00.000Z'),
    attendanceNotes: '',
    replacedByAssignmentId: null,
    replacementReason: '',
    replacedAt: null,
    replacedBy: null,
    eventDate: new Date('2026-09-02T00:00:00.000Z'),
    createdAt: new Date('2026-09-02T00:00:00.000Z'),
    updatedAt: new Date('2026-09-02T00:00:00.000Z'),
    ...overrides,
  };
}

function urgentIssueRow(overrides: Record<string, unknown> = {}) {
  const at = new Date('2026-09-02T00:00:00.000Z');
  return {
    id: 'issue_1',
    eventId: 'evt_sample_ayala',
    title: 'Power interruption',
    description: '',
    severity: 'high',
    status: 'open',
    affectedArea: 'Main Stage',
    ownerRole: 'Registration Staff',
    ownerName: 'Marco Santos',
    resolution: '',
    openedBy: 'Marco Santos',
    slaDueAt: null,
    slaStatus: 'on_track',
    escalationLevel: 'none',
    escalatedAt: null,
    escalatedBy: null,
    escalationNotes: '',
    createdAt: at,
    updatedAt: at,
    ...overrides,
  };
}

function createService(assignment: unknown) {
  const prisma = {
    opsEvent: {
      findUnique: vi.fn(async (_args?: unknown) => ({ id: 'evt_sample_unassigned', archived: false })),
    },
    opsEventOperatorDesignation: {
      findFirst: vi.fn(async () => null),
    },
    opsEventDayTask: {
      findFirst: vi.fn(async () => null),
    },
    opsUrgentIssue: {
      findFirst: vi.fn(async () => null),
    },
    opsEventDayLog: {
      create: vi.fn(async () => ({})),
    },
    opsEventClearanceLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...data, createdAt: new Date('2026-09-02T12:00:00.000Z') })),
    },
  };
  const eventAccessPolicyService = {
    requireActorRole: vi.fn(async () => undefined),
    recordForbiddenAccess: vi.fn(async () => undefined),
    sameText: vi.fn((left: string | null | undefined, right: string | null | undefined) => left?.trim().toLowerCase() === right?.trim().toLowerCase()),
  };
  const liveOperationsService = {
    createEventDayTask: vi.fn(),
    createUrgentIssue: vi.fn(async (_eventId: string, _input: unknown) => urgentIssueRow()),
    updateUrgentIssue: vi.fn(async () => urgentIssueRow()),
    escalateUrgentIssue: vi.fn(async () => urgentIssueRow()),
    updateEventDayTask: vi.fn(async (_eventId: string, taskId: string, input: { status?: string; notes?: string; ownerName?: string; slaDueAt?: string }) => ({
      id: taskId,
      eventId: 'evt_sample_ayala',
      title: 'Open registration',
      assignedRole: 'Registration Staff',
      ownerName: input.ownerName ?? 'Marco Santos',
      priority: 'normal',
      status: input.status ?? 'open',
      notes: input.notes ?? '',
      dueAt: null,
      slaDueAt: input.slaDueAt ?? null,
      createdAt: new Date('2026-09-02T00:00:00.000Z'),
      updatedAt: new Date('2026-09-02T00:00:00.000Z'),
    })),
    blockEventDayTask: vi.fn(async (_eventId: string, taskId: string) => ({ id: taskId, eventId: 'evt_sample_ayala', title: 'Open registration', assignedRole: 'Registration Staff', ownerName: 'Marco Santos', priority: 'normal', status: 'blocked', notes: '', blockedReason: 'Scanner offline', blockedAt: new Date('2026-09-02T00:00:00.000Z'), blockedBy: 'Marco Santos', dueAt: null, slaDueAt: null, createdAt: new Date('2026-09-02T00:00:00.000Z'), updatedAt: new Date('2026-09-02T00:00:00.000Z') })),
    escalateEventDayTask: vi.fn(async (_eventId: string, taskId: string) => ({ id: taskId, eventId: 'evt_sample_ayala', title: 'Open registration', assignedRole: 'Registration Staff', ownerName: 'Marco Santos', priority: 'high', status: 'open', notes: 'Need backup at the door', dueAt: null, slaDueAt: null, createdAt: new Date('2026-09-02T00:00:00.000Z'), updatedAt: new Date('2026-09-02T00:00:00.000Z') })),
    unblockEventDayTask: vi.fn(async (_eventId: string, taskId: string) => ({ id: taskId, eventId: 'evt_sample_ayala', title: 'Open registration', assignedRole: 'Registration Staff', ownerName: 'Marco Santos', priority: 'normal', status: 'open', notes: '', blockedReason: null, blockedAt: null, blockedBy: null, dueAt: null, slaDueAt: null, createdAt: new Date('2026-09-02T00:00:00.000Z'), updatedAt: new Date('2026-09-02T00:00:00.000Z') })),
  };
  const coordinatorCommandService = {
    updateCoordinatorAttendance: vi.fn(async () => coordinatorAssignmentRow()),
    replaceCoordinatorAssignment: vi.fn(),
  };
  const staffingReader = {
    findAssignmentForEventActor: vi.fn(async () => assignment),
    mapCoordinatorAssignment: vi.fn(),
  };
  const supplierCommands = {
    reportSupplierEventStatusOnSite: vi.fn().mockResolvedValue({ id: 'supplier_req_1', supplierName: 'Sonic Line Events' }),
  };
  const eventReferences = { findOperationsEvent: vi.fn(async (eventId: string) => prisma.opsEvent.findUnique({ where: { id: eventId } })) };
  const service = new EventLiveOpsCommandService(
    prisma as never,
    eventAccessPolicyService as never,
    liveOperationsService as never,
    coordinatorCommandService as never,
    staffingReader as never,
    supplierCommands as never,
    eventReferences as never,
  );
  return { service, liveOperationsService, coordinatorCommandService, eventAccessPolicyService, staffingReader, supplierCommands, prisma, eventReferences };
}

describe('EventLiveOpsCommandService event scoping', () => {
  it('rejects archived coordinator task, issue, attendance and reassignment writes before commands run', async () => {
    const { service, prisma, liveOperationsService, coordinatorCommandService, eventAccessPolicyService } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala', archived: true });
    const actor = coordinatorActor();
    const writes = [
      () => service.createEventDayTask('evt_sample_ayala', { title: 'Task', assignedRole: 'Registration Staff' }, actor),
      () => service.updateEventDayTask('evt_sample_ayala', 'task_1', { status: 'done' }, actor),
      () => service.createUrgentIssue('evt_sample_ayala', { title: 'Issue' }, actor),
      () => service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_marco', { status: 'present' }, actor),
      () => service.requestTaskReassignment('evt_sample_ayala', 'task_1', { toOwnerRole: 'Usher', reason: 'Coverage' }, actor),
    ];
    for (const write of writes) await expect(write()).rejects.toThrow('Archived coordinator events are read-only');
    expect(liveOperationsService.createEventDayTask).not.toHaveBeenCalled();
    expect(liveOperationsService.updateEventDayTask).not.toHaveBeenCalled();
    expect(liveOperationsService.createUrgentIssue).not.toHaveBeenCalled();
    expect(coordinatorCommandService.updateCoordinatorAttendance).not.toHaveBeenCalled();
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(actor, 'archived coordinator event write', 'evt_sample_ayala');
  });

  it('rejects coordinator writes when the actor is not assigned to the event', async () => {
    const { service, liveOperationsService, eventAccessPolicyService, staffingReader } = createService(null);

    await expect(
      service.createEventDayTask('evt_sample_unassigned', { title: 'Should not persist' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(staffingReader.findAssignmentForEventActor).toHaveBeenCalledWith(
      'evt_sample_unassigned',
      expect.objectContaining({ email: 'marco@pmcm.test' }),
    );
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'assigned onsite operations',
      'evt_sample_unassigned',
    );
    expect(liveOperationsService.createEventDayTask).not.toHaveBeenCalled();
  });

  it('allows coordinator task writes when the assigned role normalizes to their historical assignment role', async () => {
    const { service, liveOperationsService, prisma } = createService(
      coordinatorAssignmentRow({ role: ' floor   director ' }),
    );

    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    liveOperationsService.createEventDayTask.mockResolvedValue({
      id: 'edt_ok',
      eventId: 'evt_sample_ayala',
      title: 'Open registration',
      assignedRole: 'Floor Director',
      ownerName: '',
      priority: 'normal',
      status: 'open',
      notes: '',
      dueAt: null,
      slaDueAt: null,
      slaStatus: 'on_track',
      escalationLevel: 'none',
      escalatedAt: null,
      escalatedBy: null,
      escalationNotes: '',
      completedAt: null,
      createdAt: new Date('2026-09-02T00:00:00.000Z'),
      updatedAt: new Date('2026-09-02T00:00:00.000Z'),
    });

    await service.createEventDayTask(
      'evt_sample_ayala',
      { title: 'Open registration', assignedRole: 'Floor Director' },
      coordinatorActor(),
    );
    expect(liveOperationsService.createEventDayTask).toHaveBeenCalledTimes(1);
  });

  it('refuses a role-less coordinator assignment from creating a task, even in its own General Coordinator queue', async () => {
    const { service, liveOperationsService, prisma } = createService(
      coordinatorAssignmentRow({ role: '   ' }),
    );
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await expect(
      service.createEventDayTask(
        'evt_sample_ayala',
        { title: 'Check arrival desk', assignedRole: 'General Coordinator', ownerName: 'Marco Santos' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.createEventDayTask).not.toHaveBeenCalled();
  });

  it('does not let an unmapped historical role submit a task without its own queue name', async () => {
    const { service, liveOperationsService, prisma } = createService(
      coordinatorAssignmentRow({ role: 'Volunteer Lead' }),
    );
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await expect(
      service.createEventDayTask(
        'evt_sample_ayala',
        { title: 'Check arrival desk', assignedRole: 'General Coordinator' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.createEventDayTask).not.toHaveBeenCalled();
  });

  it('keeps coordinator task updates to progress fields so reassignment requires PMCM review', async () => {
    const { service, liveOperationsService, eventAccessPolicyService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue({
      id: 'task_registration',
      eventId: 'evt_sample_ayala',
      title: 'Open registration',
      assignedRole: 'Registration Staff',
      ownerName: 'Marco Santos',
      status: 'open',
    } as never);

    await expect(
      service.updateEventDayTask(
        'evt_sample_ayala',
        'task_registration',
        { status: 'in_progress', ownerName: 'Rhea Dela Cruz' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.updateEventDayTask).not.toHaveBeenCalled();
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'coordinator task ownership update',
      'evt_sample_ayala',
    );
  });

  it('does not let a coordinator move a task to another queue by escalating it, while escalating it in place still works', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue({
      id: 'task_registration', eventId: 'evt_sample_ayala', title: 'Open registration', assignedRole: 'Registration Staff', ownerName: 'Marco Santos', status: 'open',
    } as never);

    await expect(
      service.escalateEventDayTask('evt_sample_ayala', 'task_registration', { ownerRole: 'Usher', ownerName: 'X' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(liveOperationsService.escalateEventDayTask).not.toHaveBeenCalled();

    await service.escalateEventDayTask('evt_sample_ayala', 'task_registration', { notes: 'Need backup at the door' }, coordinatorActor());
    expect(liveOperationsService.escalateEventDayTask).toHaveBeenCalledTimes(1);
  });

  it('refuses a role-less coordinator assignment from updating a General Coordinator task in its queue', async () => {
    const { service, liveOperationsService, prisma } = createService(
      coordinatorAssignmentRow({ role: 'Volunteer Lead' }),
    );
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue({
      id: 'task_legacy_role',
      eventId: 'evt_sample_ayala',
      assignedRole: 'General Coordinator',
      ownerName: 'Marco Santos',
      status: 'open',
    } as never);

    await expect(
      service.updateEventDayTask('evt_sample_ayala', 'task_legacy_role', { status: 'in_progress' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.updateEventDayTask).not.toHaveBeenCalled();
  });

  it('keeps another coordinator out of an unmapped-role fallback task queue', async () => {
    const { service, liveOperationsService, prisma } = createService(
      coordinatorAssignmentRow({ role: 'Volunteer Lead' }),
    );
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue({
      id: 'task_legacy_other',
      eventId: 'evt_sample_ayala',
      assignedRole: 'General Coordinator',
      ownerName: 'Taylor Cruz',
      status: 'open',
    } as never);

    await expect(
      service.updateEventDayTask(
        'evt_sample_ayala',
        'task_legacy_other',
        { status: 'in_progress' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.updateEventDayTask).not.toHaveBeenCalled();
  });

  it('assigns coordinator-created urgent issues to the creator role and queue by default', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await service.createUrgentIssue('evt_sample_ayala', { title: 'Power interruption' }, coordinatorActor());

    expect(liveOperationsService.createUrgentIssue).toHaveBeenCalledWith(
      'evt_sample_ayala',
      expect.objectContaining({ ownerRole: 'Registration Staff', ownerName: 'Marco Santos' }),
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
    );
  });

  it('keeps a legacy coordinator role readable without writing it as a new issue queue', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow({ role: 'Volunteer Lead' }));
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await service.createUrgentIssue('evt_sample_ayala', { title: 'Power interruption' }, coordinatorActor());

    const input = (liveOperationsService.createUrgentIssue as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as Record<string, unknown>;
    expect(input.ownerName).toBe('Marco Santos');
    expect(input).not.toHaveProperty('ownerRole');
  });

  it('does not let a coordinator create an urgent issue in another role queue', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await expect(
      service.createUrgentIssue(
        'evt_sample_ayala',
        { title: 'Finance issue', ownerRole: 'Finance', ownerName: 'Finance Lead' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.createUrgentIssue).not.toHaveBeenCalled();
  });

  it.each(['update', 'escalate'] as const)('blocks coordinators from %s issues owned by another role', async (operation) => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsUrgentIssue.findFirst.mockResolvedValue(urgentIssueRow({ ownerRole: 'Finance', ownerName: 'Finance Lead' }) as never);
    const action = operation === 'update'
      ? service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'resolved' }, coordinatorActor())
      : service.escalateUrgentIssue('evt_sample_ayala', 'issue_1', { notes: 'Escalate this' }, coordinatorActor());

    await expect(action).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.updateUrgentIssue).not.toHaveBeenCalled();
    expect(liveOperationsService.escalateUrgentIssue).not.toHaveBeenCalled();
  });

  it.each(['update', 'escalate'] as const)('lets a coordinator report issues but not %s them, even in their own queue (UAT 10.3 hierarchy)', async (operation) => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsUrgentIssue.findFirst.mockResolvedValue(urgentIssueRow() as never);
    const action = operation === 'update'
      ? service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'resolved', resolution: 'Fixed the cable' }, coordinatorActor())
      : service.escalateUrgentIssue('evt_sample_ayala', 'issue_1', { notes: 'Needs PMCM' }, coordinatorActor());

    await expect(action).rejects.toThrow(/the event day operator or PMCM resolves or escalates them/);
    expect(liveOperationsService.updateUrgentIssue).not.toHaveBeenCalled();
    expect(liveOperationsService.escalateUrgentIssue).not.toHaveBeenCalled();

    prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue({ id: 'operator_designation_1' } as never);
    if (operation === 'update') await service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'resolved', resolution: 'Fixed the cable' }, coordinatorActor());
    else await service.escalateUrgentIssue('evt_sample_ayala', 'issue_1', { notes: 'Needs PMCM' }, coordinatorActor());
    expect(operation === 'update' ? liveOperationsService.updateUrgentIssue : liveOperationsService.escalateUrgentIssue).toHaveBeenCalledTimes(1);
  });

  it('lets a coordinator take an open issue in their own role, and nothing else (UAT 10.3)', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    const me = coordinatorAssignmentRow().coordinatorName;
    const role = coordinatorAssignmentRow().role;

    prisma.opsUrgentIssue.findFirst.mockResolvedValue({ ownerRole: role, status: 'open' } as never);
    await service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'assigned', ownerName: me }, coordinatorActor());
    expect(liveOperationsService.updateUrgentIssue).toHaveBeenCalledWith('evt_sample_ayala', 'issue_1', { status: 'assigned', ownerName: me }, expect.anything());

    // Not another role's issue, not for someone else, and not a resolve.
    prisma.opsUrgentIssue.findFirst.mockResolvedValue({ ownerRole: 'Stage Director', status: 'open' } as never);
    await expect(service.updateUrgentIssue('evt_sample_ayala', 'issue_2', { status: 'assigned', ownerName: me }, coordinatorActor())).rejects.toThrow('You can take only issues in your own role');
    await expect(service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'assigned', ownerName: 'Someone Else' }, coordinatorActor())).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'resolved', resolution: 'Done', ownerName: me }, coordinatorActor())).rejects.toBeInstanceOf(ForbiddenException);
    prisma.opsUrgentIssue.findFirst.mockResolvedValue({ ownerRole: role, status: 'resolved' } as never);
    await expect(service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { status: 'assigned', ownerName: me }, coordinatorActor())).rejects.toThrow('This issue is already closed');
    expect(liveOperationsService.updateUrgentIssue).toHaveBeenCalledTimes(1);
  });

  it('does not let a coordinator reassign an urgent issue through update or escalation fields', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsUrgentIssue.findFirst.mockResolvedValue(urgentIssueRow() as never);

    await expect(
      service.updateUrgentIssue('evt_sample_ayala', 'issue_1', { ownerRole: 'Finance', ownerName: 'Finance Lead' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.escalateUrgentIssue('evt_sample_ayala', 'issue_1', { ownerRole: 'Finance', ownerName: 'Finance Lead' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.updateUrgentIssue).not.toHaveBeenCalled();
    expect(liveOperationsService.escalateUrgentIssue).not.toHaveBeenCalled();
  });

  it('allows the designated operator to reassign an urgent issue', async () => {
    const { service, liveOperationsService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue({ id: 'operator_designation_1' } as never);
    prisma.opsUrgentIssue.findFirst.mockResolvedValue(urgentIssueRow() as never);

    await service.updateUrgentIssue(
      'evt_sample_ayala',
      'issue_1',
      { ownerRole: 'Finance', ownerName: 'Finance Lead' },
      coordinatorActor(),
    );

    expect(liveOperationsService.updateUrgentIssue).toHaveBeenCalledWith(
      'evt_sample_ayala',
      'issue_1',
      { ownerRole: 'Finance', ownerName: 'Finance Lead' },
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
    );
  });
});

describe('EventLiveOpsCommandService blocked event-day tasks', () => {
  const openTask = {
    id: 'task_registration',
    eventId: 'evt_sample_ayala',
    title: 'Open registration',
    assignedRole: 'Registration Staff',
    ownerName: 'Marco Santos',
    status: 'open',
  };

  // Rejections come from the real role gate, not the stub used by the other scope tests.
  function createServiceWithRoleGate(assignment: unknown) {
    const harness = createService(assignment);
    const policy = new EventAccessPolicyService({ write: vi.fn(async () => undefined) } as never);
    harness.eventAccessPolicyService.requireActorRole.mockImplementation(
      ((...args: Parameters<EventAccessPolicyService['requireActorRole']>) => policy.requireActorRole(...args)) as never,
    );
    return harness;
  }

  it.each([
    ['client', { id: 'usr_client', role: OpsUserRole.Client, name: 'Ana Reyes', email: 'ana@ayala.test', explicit: true }],
    ['supplier', { id: 'usr_supplier', role: OpsUserRole.Supplier, name: 'Sonic Line Events', email: 'ops@sonic.test', explicit: true }],
    ['guest', { id: 'usr_guest', role: OpsUserRole.Guest, name: 'Guest Pass', email: 'guest@ayala.test', explicit: true }],
  ])('refuses %s block and unblock before the task is read or written', async (_label, actor) => {
    const { service, liveOperationsService, prisma } = createServiceWithRoleGate(null);
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue(openTask as never);

    await expect(service.blockEventDayTask('evt_sample_ayala', 'task_registration', { reason: 'Power out' }, actor as never))
      .rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.unblockEventDayTask('evt_sample_ayala', 'task_registration', actor as never))
      .rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.blockEventDayTask).not.toHaveBeenCalled();
    expect(liveOperationsService.unblockEventDayTask).not.toHaveBeenCalled();
  });

  it('refuses a coordinator block or unblock on a task outside their queue', async () => {
    const { service, liveOperationsService, eventAccessPolicyService, prisma } = createServiceWithRoleGate(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue({ ...openTask, assignedRole: 'Access Lead', ownerName: 'Taylor Cruz' } as never);

    await expect(service.blockEventDayTask('evt_sample_ayala', 'task_registration', { reason: 'Power out' }, coordinatorActor()))
      .rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.unblockEventDayTask('evt_sample_ayala', 'task_registration', coordinatorActor()))
      .rejects.toBeInstanceOf(ForbiddenException);

    expect(liveOperationsService.blockEventDayTask).not.toHaveBeenCalled();
    expect(liveOperationsService.unblockEventDayTask).not.toHaveBeenCalled();
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'coordinator task scope',
      'evt_sample_ayala',
    );
  });

  it('lets the assigned coordinator block their own queue task and PMCM block any task', async () => {
    const { service, liveOperationsService, prisma } = createServiceWithRoleGate(coordinatorAssignmentRow());
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    prisma.opsEventDayTask.findFirst.mockResolvedValue(openTask as never);

    await service.blockEventDayTask('evt_sample_ayala', 'task_registration', { reason: 'Scanner offline' }, coordinatorActor());
    await service.blockEventDayTask('evt_sample_ayala', 'task_registration', { reason: 'Venue access held' }, pmcmAdminActor());

    expect(liveOperationsService.blockEventDayTask).toHaveBeenNthCalledWith(
      1,
      'evt_sample_ayala',
      'task_registration',
      { reason: 'Scanner offline' },
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
    );
    expect(liveOperationsService.blockEventDayTask).toHaveBeenNthCalledWith(
      2,
      'evt_sample_ayala',
      'task_registration',
      { reason: 'Venue access held' },
      expect.objectContaining({ role: OpsUserRole.PmcmAdmin }),
    );
  });
});

describe('EventLiveOpsCommandService coordinator attendance self-scope', () => {
  it('rejects a coordinator marking a different assignment on the same event', async () => {
    const { service, coordinatorCommandService, eventAccessPolicyService, staffingReader } = createService(
      coordinatorAssignmentRow(),
    );

    await expect(
      service.updateCoordinatorAttendance(
        'evt_sample_ayala',
        'coord_asg_ayala_rhea',
        { status: 'absent' },
        coordinatorActor(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(staffingReader.findAssignmentForEventActor).toHaveBeenCalledWith(
      'evt_sample_ayala',
      expect.objectContaining({ coordinatorId: 'coord_marco', email: 'marco@pmcm.test' }),
    );
    expect(coordinatorCommandService.updateCoordinatorAttendance).not.toHaveBeenCalled();
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'coordinator attendance',
      'evt_sample_ayala',
    );
  });

  it('allows a coordinator marking their own assignment', async () => {
    const { service, coordinatorCommandService } = createService(coordinatorAssignmentRow());
    const input = { status: 'present' };
    const actor = coordinatorActor();

    await service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_marco', input, actor);

    expect(coordinatorCommandService.updateCoordinatorAttendance).toHaveBeenCalledWith(
      'evt_sample_ayala',
      'coord_asg_ayala_marco',
      input,
      actor,
      { allowAnotherAssignment: false },
    );
  });

  // This test does NOT on its own prove the guard is role-gated rather than null-gated.
  // createService(null) makes the gate return assignment: null, and a null-gated guard
  // (`actorAssignment && actorAssignment.id !== assignmentId`) would skip the comparison
  // too, so it would pass this test as well. The observable contract is pinned by this
  // test and the rejection test TOGETHER. Role-gating is chosen because it does not
  // depend on the gate continuing to return null for non-Coordinators — not because a
  // unit test distinguishes the two.
  it('allows a PmcmAdmin to mark any coordinator assignment', async () => {
    const { service, coordinatorCommandService } = createService(null);
    const input = { status: 'absent' };
    const actor = pmcmAdminActor();

    await service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_rhea', input, actor);

    expect(coordinatorCommandService.updateCoordinatorAttendance).toHaveBeenCalledWith(
      'evt_sample_ayala',
      'coord_asg_ayala_rhea',
      input,
      actor,
      { allowAnotherAssignment: false },
    );
  });

  it('lets the ingress and egress staff mark another coordinator and log clearance, and refuses other roles (UAT 9.7, 10.4)', async () => {
    const ingress = createService(coordinatorAssignmentRow({ role: 'Ingress and Egress Assistant' }));
    const input = { status: 'present', notes: 'Signed in at the loading bay' };
    await ingress.service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_rhea', input, coordinatorActor());
    expect(ingress.coordinatorCommandService.updateCoordinatorAttendance).toHaveBeenCalledWith(
      'evt_sample_ayala', 'coord_asg_ayala_rhea', input, expect.anything(), { allowAnotherAssignment: true },
    );
    const logged = await ingress.service.logClearance('evt_sample_ayala', { kind: 'asset_return', item: 'Raffle prizes (12 boxes)', belongsTo: 'Client', status: 'returned' }, coordinatorActor());
    expect(logged).toMatchObject({ kind: 'asset_return', item: 'Raffle prizes (12 boxes)', belongsTo: 'Client', status: 'returned', handledBy: coordinatorActor().name, handledByRole: 'Ingress and Egress Assistant' });
    expect(ingress.prisma.opsEventDayLog.create).toHaveBeenCalled();

    const floor = createService(coordinatorAssignmentRow());
    await expect(floor.service.logClearance('evt_sample_ayala', { kind: 'venue_clearance', item: 'Main Hall', status: 'cleared' }, coordinatorActor()))
      .rejects.toThrow('Only the ingress and egress staff, the event day operator or PMCM log asset returns and venue clearance');
    expect(floor.prisma.opsEventClearanceLog.create).not.toHaveBeenCalled();
  });

  it('allows the designated Event Day System Operator to mark another assignment', async () => {
    const { service, coordinatorCommandService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue({
      id: 'op_designation',
      eventId: 'evt_sample_ayala',
      coordinatorId: 'coord_marco',
      revokedAt: null,
    } as never);
    const input = { status: 'present', notes: 'Checked in at command desk' };

    await service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_rhea', input, coordinatorActor());

    expect(coordinatorCommandService.updateCoordinatorAttendance).toHaveBeenCalledWith(
      'evt_sample_ayala',
      'coord_asg_ayala_rhea',
      input,
      expect.objectContaining({ coordinatorId: 'coord_marco' }),
      { allowAnotherAssignment: true },
    );
  });

  it('ends delegated attendance authority once the designation is revoked', async () => {
    const { service, coordinatorCommandService, prisma } = createService(coordinatorAssignmentRow());
    prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue(null as never);

    await expect(
      service.updateCoordinatorAttendance('evt_sample_ayala', 'coord_asg_ayala_rhea', { status: 'present' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.opsEventOperatorDesignation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ eventId: 'evt_sample_ayala', revokedAt: null }) }),
    );
    expect(coordinatorCommandService.updateCoordinatorAttendance).not.toHaveBeenCalled();
  });

  it('rejects supplier verification from a non-ingress coordinator', async () => {
    const { service, eventAccessPolicyService, staffingReader, prisma } = createService(
      coordinatorAssignmentRow({ role: 'Floor Director' }),
    );
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);

    await expect(
      service.verifySupplierEventStatus('evt_sample_ayala', 'supplier_req_1', { verificationStatus: 'verified' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(staffingReader.findAssignmentForEventActor).toHaveBeenCalled();
    expect(eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'supplier setup verification',
      'evt_sample_ayala',
    );
  });

  it('lets only the ingress coordinator, a designated operator or PMCM report supplier status on site', async () => {
    const floor = createService(coordinatorAssignmentRow({ role: 'Floor Director' }));
    floor.prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    floor.prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue(null as never);
    await expect(
      floor.service.reportSupplierEventStatus('evt_sample_ayala', 'supplier_req_1', { status: 'arrived' }, coordinatorActor()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(floor.eventAccessPolicyService.recordForbiddenAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: OpsUserRole.Coordinator }),
      'supplier on-site status report',
      'evt_sample_ayala',
    );
    expect(floor.supplierCommands.reportSupplierEventStatusOnSite).not.toHaveBeenCalled();

    const ingress = createService(coordinatorAssignmentRow({ role: 'Ingress and Egress Assistant' }));
    ingress.prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_sample_ayala' } as never);
    ingress.prisma.opsEventOperatorDesignation.findFirst.mockResolvedValue(null as never);
    await ingress.service.reportSupplierEventStatus('evt_sample_ayala', 'supplier_req_1', { status: 'arrived' }, coordinatorActor());
    expect(ingress.supplierCommands.reportSupplierEventStatusOnSite).toHaveBeenCalledWith(
      'evt_sample_ayala', 'supplier_req_1', { status: 'arrived' }, expect.objectContaining({ role: OpsUserRole.Coordinator }),
    );
  });
});
