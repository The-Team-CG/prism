import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * The app's own PDF renderers, so a seeded proposal or statement is the same file the app issues. They are TypeScript
 * modules written for the API's build: they import `@prism/kernel/shared` and write relative imports without an
 * extension. A resolve hook, limited to the API's source folder, maps both for plain Node.
 */

const SOURCE_ROOT = new URL('../../', import.meta.url).href;
const KERNEL = pathToFileURL(fileURLToPath(new URL('./showcase-pdf-kernel.mjs', import.meta.url))).href;
let renderers;

export async function documentRenderers() {
  if (renderers) return renderers;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (!context.parentURL?.startsWith(SOURCE_ROOT)) return nextResolve(specifier, context);
      if (specifier === '@prism/kernel/shared') return { url: KERNEL, shortCircuit: true };
      if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL.endsWith('.ts')) return nextResolve(`${specifier}.ts`, context);
      return nextResolve(specifier, context);
    },
  });
  const [billing, proposal, text] = await Promise.all([
    import('../../modules/commercial/application/billing/documents/billing-documents.ts'),
    import('../../modules/commercial/application/quotes/proposal-pdf.ts'),
    import('../../kernel/shared/text-pdf.ts'),
  ]);
  renderers = { statement: billing.renderBillingStatementPdf, proposal: proposal.renderProposalPdf, text: text.renderTextPdf, wrap: text.wrapPdfText };
  return renderers;
}
