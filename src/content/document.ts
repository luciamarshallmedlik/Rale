export type LegalDocument = {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; paragraphs: string[] }[];
};

// The address and email are placeholders until the founder has them. Shown as written, so a draft never looks finished.
export const COMPANY_NAME = "Rale Holdings Limited";
export const COMPANY_DETAILS = `${COMPANY_NAME}, a company registered in England and Wales, whose registered office is at [registered address, London]`;
export const CONTACT_EMAIL = "[contact email address]";
export const LAST_UPDATED = "14 December 2026";
