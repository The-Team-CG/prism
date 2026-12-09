import type { EnvProblem, EnvReader } from '../mail/mail-config';

export const BACKGROUND_JOB_SWITCHES = {
  'abandoned-upload-cleanup': 'PRISM_DISABLE_ABANDONED_UPLOAD_CLEANUP_JOB',
  'ai-event-day': 'PRISM_DISABLE_AI_EVENT_DAY_JOB',
  'ai-practices': 'PRISM_DISABLE_AI_PRACTICES',
  'ai-small-jobs': 'PRISM_DISABLE_AI_SMALL_JOBS',
  'auto-freeze': 'PRISM_DISABLE_AUTO_FREEZE_JOB',
  compliance: 'PRISM_DISABLE_COMPLIANCE_JOB',
  'conforme-billing': 'PRISM_DISABLE_CONFORME_BILLING_JOB',
  'conforme-reminder': 'PRISM_DISABLE_CONFORME_REMINDER_JOB',
  'coordinator-acknowledgement': 'PRISM_DISABLE_COORDINATOR_ACKNOWLEDGEMENT_JOB',
  'end-of-day-recap': 'PRISM_DISABLE_END_OF_DAY_RECAP_JOB',
  'file-requirement-reminder': 'PRISM_DISABLE_FILE_REQUIREMENT_REMINDER_JOB',
  'inquiry-auto-triage': 'PRISM_DISABLE_INQUIRY_AUTO_TRIAGE_JOB',
  'inquiry-draft': 'PRISM_DISABLE_INQUIRY_DRAFT_JOB',
  'inquiry-question-reminder': 'PRISM_DISABLE_INQUIRY_QUESTION_REMINDER_JOB',
  'live-ops-overdue-task': 'PRISM_DISABLE_LIVE_OPS_OVERDUE_TASK_JOB',
  'notification-escalation': 'PRISM_DISABLE_NOTIFICATION_ESCALATION_JOB',
  'payment-risk': 'PRISM_DISABLE_PAYMENT_RISK_JOB',
  'privacy-retention-sweep': 'PRISM_DISABLE_PRIVACY_RETENTION_SWEEP',
  'supplier-ingress-late': 'PRISM_DISABLE_SUPPLIER_INGRESS_LATE_JOB',
  'supplier-readiness-request': 'PRISM_DISABLE_SUPPLIER_READINESS_REQUEST_JOB',
  'wrap-up-reminder': 'PRISM_DISABLE_WRAP_UP_REMINDER_JOB',
} as const;

export type BackgroundJob = keyof typeof BACKGROUND_JOB_SWITCHES;

const DISABLED_VALUES = new Set(['1', 'true']);
const ENABLED_VALUES = new Set(['', '0', 'false']);

function normalizedSwitch(value: string | undefined) {
  return (value ?? '').trim().toLowerCase();
}

export function isBackgroundJobDisabled(job: BackgroundJob, read: EnvReader = (name) => process.env[name]): boolean {
  return DISABLED_VALUES.has(normalizedSwitch(read(BACKGROUND_JOB_SWITCHES[job])));
}

export function backgroundJobSwitchProblems(read: EnvReader): EnvProblem[] {
  return Object.values(BACKGROUND_JOB_SWITCHES)
    .filter((name) => {
      const value = normalizedSwitch(read(name));
      return !DISABLED_VALUES.has(value) && !ENABLED_VALUES.has(value);
    })
    .map((name) => ({ name, message: 'must be 1 or true to turn the job off, or 0, false or unset to run it' }));
}
