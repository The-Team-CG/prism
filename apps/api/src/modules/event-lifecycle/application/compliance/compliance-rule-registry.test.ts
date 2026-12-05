import { describe, expect, it } from 'vitest';
import {
  COMPLIANCE_RULE_REGISTRY,
  evaluateComplianceRuleForPhase,
  type ComplianceEvaluationContext,
} from './compliance-rule-registry';

const base: ComplianceEvaluationContext = {
  phase: 'planning',
  event: { id: 'evt_1', status: 'planning', eventDate: new Date('2026-10-01T00:00:00.000Z'), walkInPolicy: 'closed', walkInThreshold: 200 },
  inquiry: { eventType: 'corporate' },
  briefings: [{ id: 'brief_1' }],
  documents: [{ id: 'doc_conforme', type: 'signed_conforme', status: 'accepted' }],
  suppliers: [{ id: 'sup_1', supplierName: 'Caterer', category: 'Catering', assignmentStatus: 'confirmed', readinessStatus: 'ready' }],
  coverageRequirements: [{ role: 'Lead', required: 1 }],
  coordinatorAssignments: [{ role: 'Lead', status: 'acknowledged', withdrawnAt: null }],
  billingSources: [{ id: 'bill_1', status: 'approved' }],
  fileRequirements: [{ key: 'signed_conforme', status: 'complete', detail: 'accepted' }],
  guestRosterCount: 10,
};

const past = new Date('2026-09-01T00:00:00.000Z');

function withFailure(key: string): ComplianceEvaluationContext {
  const context = structuredClone(base) as ComplianceEvaluationContext;
  if (key === 'lifecycle_phase_aligned') context.event.status = 'closure';
  if (key === 'signed_conforme') { context.documents = []; context.fileRequirements[0].status = 'missing'; }
  if (key === 'briefing_submitted') context.briefings = [];
  if (key === 'supplier_readiness_confirmed') context.suppliers[0].readinessStatus = 'pending';
  if (key === 'coordinator_coverage') context.coordinatorAssignments = [];
  if (key === 'billing_source_approved') context.billingSources[0].status = 'draft';
  if (key === 'required_file_items_complete') context.fileRequirements[0].status = 'missing';
  if (key === 'guest_policy_configured') context.event.walkInThreshold = 0;
  if (key === 'event_date_relative_to_now') context.event.eventDate = new Date('2026-08-01T00:00:00.000Z');
  return context;
}

describe('compliance rule registry', () => {
  it('has six universal Must-Fix items and fifteen event-type rules', () => {
    const universal = COMPLIANCE_RULE_REGISTRY.filter((rule) => rule.scope === 'universal');
    expect(universal).toHaveLength(6);
    expect(universal.every((rule) => rule.severity === 'must_fix')).toBe(true);
    expect(COMPLIANCE_RULE_REGISTRY.filter((rule) => rule.scope === 'event_type')).toHaveLength(15);
    expect(new Set(COMPLIANCE_RULE_REGISTRY.map((rule) => rule.conditionKey)).size).toBe(COMPLIANCE_RULE_REGISTRY.length);
  });

  it('applies an event-type rule only to its event type and checks the real facts', () => {
    const catering = COMPLIANCE_RULE_REGISTRY.find((rule) => rule.conditionKey === 'event_type_celebration_catering_confirmed')!;
    const celebration = { ...base, inquiry: { eventType: 'Private celebration' } };
    expect(evaluateComplianceRuleForPhase(catering, 'planning', base, past).status).toBe('not_applicable');
    expect(evaluateComplianceRuleForPhase(catering, 'planning', celebration, past).status).toBe('satisfied');
    const unconfirmed = { ...celebration, suppliers: [{ ...base.suppliers[0], assignmentStatus: 'requested' }] };
    expect(evaluateComplianceRuleForPhase(catering, 'planning', unconfirmed, past).status).toBe('not_satisfied');

    const security = COMPLIANCE_RULE_REGISTRY.find((rule) => rule.conditionKey === 'event_type_public_security_assigned')!;
    expect(evaluateComplianceRuleForPhase(security, 'planning', { ...base, inquiry: { eventType: 'Music festival' } }, past).status).toBe('not_satisfied');
  });

  it('applies no event-type rule to an event PMCM does not run', () => {
    const wedding = { ...base, inquiry: { eventType: 'Garden wedding' } };
    const eventTypeRules = COMPLIANCE_RULE_REGISTRY.filter((rule) => rule.scope === 'event_type');
    expect(eventTypeRules.map((rule) => evaluateComplianceRuleForPhase(rule, 'planning', wedding, past).status)).toEqual(eventTypeRules.map(() => 'not_applicable'));
  });

  it.each(COMPLIANCE_RULE_REGISTRY.filter((rule) => rule.scope !== 'event_type'))('$conditionKey has satisfied, failed and not-applicable outcomes', (rule) => {
    const phase = rule.phases[0];
    const satisfied = evaluateComplianceRuleForPhase(rule, phase, { ...base, phase }, past);
    const failed = evaluateComplianceRuleForPhase(rule, phase, { ...withFailure(rule.conditionKey), phase }, past);
    const notApplicable = evaluateComplianceRuleForPhase(rule, 'unknown_phase', base, past);
    expect(satisfied.status).toBe('satisfied');
    expect(failed.status).toBe('not_satisfied');
    expect(notApplicable.status).toBe('not_applicable');
    expect(satisfied.evidence.length).toBeGreaterThan(0);
    expect(failed.evidence.length).toBeGreaterThan(0);
    expect(notApplicable.evidence.length).toBeGreaterThan(0);
  });

  it('accepts a conforme signed in the portal or an accepted uploaded copy, but not one still waiting for acceptance', () => {
    const rule = COMPLIANCE_RULE_REGISTRY.find((item) => item.conditionKey === 'signed_conforme')!;
    const conforme = (status: string, documents: ComplianceEvaluationContext['documents'] = []) =>
      evaluateComplianceRuleForPhase(rule, 'planning', { ...base, documents, fileRequirements: [{ key: 'signed_conforme', status, detail: '' }] }, past).status;
    expect(conforme('approved')).toBe('satisfied');
    expect(conforme('submitted')).toBe('satisfied');
    expect(conforme('pending', [{ id: 'doc_scan', type: 'signed_conforme', status: 'uploaded' }])).toBe('not_satisfied');
    expect(conforme('missing', [{ id: 'doc_scan', type: 'signed_conforme', status: 'approved' }])).toBe('satisfied');
  });

  it('treats an event with a recorded end or a completed status as aligned with post-event', () => {
    const rule = COMPLIANCE_RULE_REGISTRY.find((item) => item.conditionKey === 'lifecycle_phase_aligned')!;
    const inClosure = (event: Partial<ComplianceEvaluationContext['event']>) =>
      evaluateComplianceRuleForPhase(rule, 'closure', { ...base, phase: 'closure', event: { ...base.event, ...event } }, past).status;
    expect(inClosure({ status: 'event_day', actualEndedAt: new Date('2026-09-07T13:00:00.000Z') })).toBe('satisfied');
    expect(inClosure({ status: 'completed' })).toBe('satisfied');
    expect(inClosure({ status: 'event_day' })).toBe('not_satisfied');
    expect(inClosure({ status: 'planning' })).toBe('not_satisfied');
  });

  it('uses the injected clock for the date rule', () => {
    const rule = COMPLIANCE_RULE_REGISTRY.find((item) => item.conditionKey === 'event_date_relative_to_now')!;
    expect(evaluateComplianceRuleForPhase(rule, 'planning', base, new Date('2026-09-30T00:00:00.000Z')).status).toBe('satisfied');
    expect(evaluateComplianceRuleForPhase(rule, 'planning', base, new Date('2026-10-02T00:00:00.000Z')).status).toBe('not_satisfied');
  });

  it('states the upcoming-date condition and the closure or postponement next step once the date has passed', () => {
    const rule = COMPLIANCE_RULE_REGISTRY.find((item) => item.conditionKey === 'event_date_relative_to_now')!;
    const passed = evaluateComplianceRuleForPhase(rule, 'planning', base, new Date('2026-10-02T00:00:00.000Z'));

    expect(rule.title).toBe('Event date is upcoming');
    expect(passed.status).toBe('not_satisfied');
    expect(passed.evidence.join(' ')).toContain('before evaluation time');
    expect(rule.remediation).toBe(
      'The event date has passed. Move to post-event if the event took place, or record a postponement with the new date.',
    );
  });
});
