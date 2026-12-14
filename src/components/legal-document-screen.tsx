import type { Href } from "expo-router";

import { DocumentScreen, DocumentSection, Paragraph } from "@/components/document-screen";
import type { LegalDocument } from "@/content/document";

export function LegalDocumentScreen({ document, related }: { document: LegalDocument; related: { label: string; href: Href } }) {
  return (
    <DocumentScreen title={document.title} intro={document.intro} updated={document.updated} related={related}>
      {document.sections.map((section) => (
        <DocumentSection key={section.heading} heading={section.heading}>
          {section.paragraphs.map((paragraph) => (
            <Paragraph key={paragraph}>{paragraph}</Paragraph>
          ))}
        </DocumentSection>
      ))}
    </DocumentScreen>
  );
}
