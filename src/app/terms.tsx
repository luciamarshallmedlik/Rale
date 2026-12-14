import { LegalDocumentScreen } from "@/components/legal-document-screen";
import { TERMS } from "@/content/terms";

export default function TermsScreen() {
  return <LegalDocumentScreen document={TERMS} related={{ label: "Privacy policy", href: "/privacy" }} />;
}
