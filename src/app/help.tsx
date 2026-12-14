import { DocumentScreen, DocumentSection, Paragraph, Question } from "@/components/document-screen";
import { HELP } from "@/content/help";

export default function HelpScreen() {
  return (
    <DocumentScreen title={HELP.title} intro={HELP.intro}>
      {HELP.topics.map((topic) => (
        <DocumentSection key={topic.heading} heading={topic.heading}>
          {topic.questions.flatMap(({ question, answer }) => [
            <Question key={`${question} q`}>{question}</Question>,
            <Paragraph key={`${question} a`}>{answer}</Paragraph>,
          ])}
        </DocumentSection>
      ))}
    </DocumentScreen>
  );
}
