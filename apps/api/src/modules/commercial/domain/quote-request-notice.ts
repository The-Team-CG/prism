export function quoteRequestNotice(input: { category: string; link: string; invited: boolean; fileCount: number }) {
  const files = input.fileCount ? ` PMCM attached ${input.fileCount === 1 ? 'a file' : `${input.fileCount} files`} for you.` : '';
  const open = input.invited
    ? 'First set up your supplier portal account from the invitation P.R.I.S.M just sent you, then open the request'
    : 'Open it in your supplier portal';
  return `PMCM requested a ${input.category} quote from you.${files} ${open}: ${input.link}`;
}
