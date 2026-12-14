import { LegalDocumentScreen } from "@/components/legal-document-screen";
import { PRIVACY } from "@/content/privacy";

export default function PrivacyScreen() {
  return <LegalDocumentScreen document={PRIVACY} related={{ label: "Terms", href: "/terms" }} />;
}
