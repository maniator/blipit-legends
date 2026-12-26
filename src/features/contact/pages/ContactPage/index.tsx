import * as React from "react";

import { useBackFromHelp } from "@feat/help/hooks/useBackFromHelp";
import Icon from "@shared/components/Icon";
import {
  buildIssueUrl,
  buildReportEmailUrl,
  CONTACT_EMAIL,
  describeReport,
} from "@shared/utils/reportLinks";
import { useSearchParams } from "react-router";

import {
  BackBtn,
  Card,
  ContactLink,
  Copy,
  Divider,
  FormHint,
  FormList,
  OfflineNote,
  PageContainer,
  PageHeader,
  PageTitle,
  SecondaryLink,
  SubTitle,
} from "./styles";

const ISSUE_FORMS = [
  {
    template: "bug_report.yml",
    hasDetails: true,
    label: "Something is broken",
    hint: "A crash, a button that does nothing, missing data, or trouble with the picture or sound.",
    testId: "contact-page-issue-link",
  },
  {
    template: "wrong_play.yml",
    hasDetails: true,
    label: "A play or call looks wrong",
    hint: "The baseball wasn't right, like a wrong score or a runner on the wrong base.",
    testId: "contact-page-wrong-play-link",
  },
  {
    template: "feature_request.yml",
    hasDetails: false,
    label: "Suggest an idea",
    hint: "Something you would like the game to do, or do better.",
    testId: "contact-page-idea-link",
  },
] as const;

const ContactPage: React.FunctionComponent = () => {
  const handleBack = useBackFromHelp("/");
  const [searchParams] = useSearchParams();
  const [isOnline, setIsOnline] = React.useState(() => navigator.onLine);

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const fromDataUpgrade = searchParams.get("source") === "data-upgrade";
  const code = /^\w{1,20}$/.exec(searchParams.get("code") ?? "")?.[0];
  const details = describeReport({
    source: fromDataUpgrade ? "data-upgrade" : "contact-page",
    code,
  });

  return (
    <PageContainer data-testid="contact-page">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={handleBack}
          data-testid="contact-page-back-button"
          aria-label="Go back"
        >
          ← Back
        </BackBtn>
      </PageHeader>

      <PageTitle>
        <Icon name="contact" /> Report a bug or idea
      </PageTitle>
      <Copy>Spotted something odd, or have an idea? Report it on GitHub, or email Gumlark.</Copy>

      {fromDataUpgrade && (
        <Card data-testid="contact-page-data-upgrade-hint">
          <SubTitle>Your data can&apos;t be opened?</SubTitle>
          <Copy>
            {code && `The problem code ${code} is filled in for you. `}
            Please keep your data on this device while I look into it.
          </Copy>
        </Card>
      )}

      <Card>
        <SubTitle>Report it on GitHub</SubTitle>
        <Copy>
          Pick what fits, and GitHub opens a short form in a new tab. You need a free GitHub
          account, and everyone can see what you post there.
        </Copy>
        {isOnline ? (
          <FormList>
            {ISSUE_FORMS.map(({ template, hasDetails, label, hint, testId }) => (
              <li key={template}>
                <SecondaryLink
                  href={buildIssueUrl(template, hasDetails ? details : undefined)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={testId}
                >
                  {label}
                </SecondaryLink>
                <FormHint>{hint}</FormHint>
              </li>
            ))}
          </FormList>
        ) : (
          <OfflineNote data-testid="contact-page-offline-note">
            <Icon name="offline" /> You appear to be offline. Connect to the internet to report it
            on GitHub.
          </OfflineNote>
        )}
      </Card>

      <Divider />

      <Card>
        <SubTitle>No GitHub account? Email Gumlark</SubTitle>
        <ContactLink href={buildReportEmailUrl(details)} data-testid="contact-page-email-link">
          {CONTACT_EMAIL}
        </ContactLink>
      </Card>
    </PageContainer>
  );
};

export default ContactPage;
