export async function submitFromEditor(steps: {
  save(): Promise<unknown>;
  submit(): Promise<unknown>;
  refreshDashboard(): Promise<unknown>;
  refreshEventDrafts(): Promise<unknown>;
  close(): void;
}): Promise<void> {
  await steps.save();
  await steps.submit();
  await Promise.all([steps.refreshDashboard(), steps.refreshEventDrafts()]);
  steps.close();
}
