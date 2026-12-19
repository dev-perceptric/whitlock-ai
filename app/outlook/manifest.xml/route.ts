// The Outlook add-in manifest. Firms sideload it, or an admin deploys it from the
// Microsoft 365 admin center. It works in Outlook on the web, Windows and Mac.
// Every URL comes from APP_URL. Icons are the Word add-in's.

/** Fixed id: Office uses it to know this is the same add-in after updates. */
const ADDIN_ID = "64b12ad6-a838-4dd3-ae93-087d1a8a1da1";
const VERSION = "1.0.0.0";

function xml(base: string): string {
  const host = new URL(base).host;
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0"
  xsi:type="MailApp">
  <Id>${ADDIN_ID}</Id>
  <Version>${VERSION}</Version>
  <ProviderName>Whitlock</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Whitlock"/>
  <Description DefaultValue="Save emails to a matter, ask about a thread and its attachments, draft replies, and review attached contracts, using your firm's Whitlock workspace."/>
  <IconUrl DefaultValue="${base}/word/icon-64.png"/>
  <HighResolutionIconUrl DefaultValue="${base}/word/icon-128.png"/>
  <SupportUrl DefaultValue="${base}/outlook"/>
  <AppDomains>
    <AppDomain>https://${host}</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Mailbox"/>
  </Hosts>
  <Requirements>
    <Sets>
      <Set Name="Mailbox" MinVersion="1.8"/>
    </Sets>
  </Requirements>
  <FormSettings>
    <Form xsi:type="ItemRead">
      <DesktopSettings>
        <SourceLocation DefaultValue="${base}/outlook"/>
        <RequestedHeight>450</RequestedHeight>
      </DesktopSettings>
    </Form>
  </FormSettings>
  <Permissions>ReadItem</Permissions>
  <Rule xsi:type="RuleCollection" Mode="Or">
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Read"/>
  </Rule>
  <DisableEntityHighlighting>false</DisableEntityHighlighting>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Requirements>
      <bt:Sets DefaultMinVersion="1.8">
        <bt:Set Name="Mailbox"/>
      </bt:Sets>
    </Requirements>
    <Hosts>
      <Host xsi:type="MailHost">
        <DesktopFormFactor>
          <ExtensionPoint xsi:type="MessageReadCommandSurface">
            <OfficeTab id="TabDefault">
              <Group id="Whitlock.Group">
                <Label resid="Whitlock.Label"/>
                <Control xsi:type="Button" id="Whitlock.Open">
                  <Label resid="Whitlock.Label"/>
                  <Supertip>
                    <Title resid="Whitlock.Label"/>
                    <Description resid="Whitlock.Tip"/>
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16"/>
                    <bt:Image size="32" resid="Icon.32"/>
                    <bt:Image size="80" resid="Icon.80"/>
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <SourceLocation resid="Pane.Url"/>
                  </Action>
                </Control>
              </Group>
            </OfficeTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
    <Resources>
      <bt:Images>
        <bt:Image id="Icon.16" DefaultValue="${base}/word/icon-16.png"/>
        <bt:Image id="Icon.32" DefaultValue="${base}/word/icon-32.png"/>
        <bt:Image id="Icon.80" DefaultValue="${base}/word/icon-80.png"/>
      </bt:Images>
      <bt:Urls>
        <bt:Url id="Pane.Url" DefaultValue="${base}/outlook"/>
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="Whitlock.Label" DefaultValue="Whitlock"/>
      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="Whitlock.Tip" DefaultValue="Open Whitlock next to this email."/>
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>
`;
}

// Drops one trailing slash. Matches the "/" in "https://a.com/"; nothing in "https://a.com".
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fa.com%2F
const TRAILING_SLASH = /\/$/;

export function GET(req: Request) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(TRAILING_SLASH, "");
  return new Response(xml(base), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": 'attachment; filename="whitlock-outlook-manifest.xml"' },
  });
}
