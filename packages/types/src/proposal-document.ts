import { PROPOSAL_DRAFT_SECTION_TITLES } from "./schemas/ai-governance.js";

export interface PrismProposalPackageItem {
  description: string;
  quantity: number;
}

export interface PrismProposalPackageCategory {
  category: string;
  subtotal: number;
  items: PrismProposalPackageItem[];
}

export interface PrismProposalPackage {
  total: number;
  categories: PrismProposalPackageCategory[];
}

export interface PrismProposalTextSection {
  heading: string | null;
  paragraphs: string[];
}

export interface PrismProposalLineSource {
  category: string;
  description: string;
  quantity: number;
  totalAmount: number;
}

export function proposalPackage(lines: readonly PrismProposalLineSource[]): PrismProposalPackage {
  const categories = new Map<string, PrismProposalPackageCategory>();
  for (const line of lines) {
    const name = line.category.trim() || "Other";
    const category = categories.get(name) ?? { category: name, subtotal: 0, items: [] };
    category.subtotal += line.totalAmount;
    category.items.push({ description: line.description.trim(), quantity: line.quantity });
    categories.set(name, category);
  }
  const grouped = [...categories.values()];
  return { total: grouped.reduce((sum, category) => sum + category.subtotal, 0), categories: grouped };
}

const SECTION_TITLES = new Set<string>(Object.values(PROPOSAL_DRAFT_SECTION_TITLES));

export function proposalTextSections(text: string): PrismProposalTextSection[] {
  const sections: PrismProposalTextSection[] = [];
  for (const block of text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((value) => value.trim()).filter(Boolean)) {
    const [first = "", ...rest] = block.split("\n");
    if (SECTION_TITLES.has(first.trim())) {
      sections.push({ heading: first.trim(), paragraphs: rest.join("\n").trim() ? [rest.join("\n").trim()] : [] });
      continue;
    }
    const current = sections[sections.length - 1];
    if (current) current.paragraphs.push(block);
    else sections.push({ heading: null, paragraphs: [block] });
  }
  return sections;
}
