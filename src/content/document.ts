export type LegalDocument = {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; paragraphs: string[] }[];
};

// Facts the founder still has to supply. Shown as written until they're filled in, so a draft never looks finished.
export const COMPANY_NAME = "[company name]";
export const COMPANY_DETAILS = `${COMPANY_NAME}, a company registered in England and Wales with company number [company number], whose registered office is at [registered address]`;
export const CONTACT_EMAIL = "[contact email]";
export const LAST_UPDATED = "14 December 2026";
