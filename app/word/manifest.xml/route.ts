// The Office add-in manifest. Firms sideload it, or an admin deploys it from the
// Microsoft 365 admin center. Every URL comes from APP_URL.

/** Fixed id: Office uses it to know this is the same add-in after updates. */
const ADDIN_ID = "e1734033-52a2-42da-9191-17c1819fec26";
const VERSION = "1.0.0.0";

function xml(base: string): string {
  const host = new URL(base).host;
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:ov="http://schemas.microsoft.com/office/taskpaneappversionoverrides"
  xsi:type="TaskPaneApp">
  <Id>${ADDIN_ID}</Id>
  <Version>${VERSION}</Version>
  <ProviderName>Whitlock</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Whitlock"/>
  <Description DefaultValue="Ask about a contract, mark it up with tracked changes, and draft clauses, using your firm's Whitlock workspace."/>
  <IconUrl DefaultValue="${base}/word/icon-32.png"/>
  <HighResolutionIconUrl DefaultValue="${base}/word/icon-64.png"/>
  <SupportUrl DefaultValue="${base}/word"/>
  <AppDomains>
    <AppDomain>https://${host}</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Document"/>
  </Hosts>
  <Requirements>
    <Sets DefaultMinVersion="1.4">
      <Set Name="WordApi" MinVersion="1.4"/>
    </Sets>
  </Requirements>
  <DefaultSettings>
    <SourceLocation DefaultValue="${base}/word"/>
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Hosts>
      <Host xsi:type="Document">
        <DesktopFormFactor>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <OfficeTab id="TabHome">
              <Group id="Whitlock.Group">
                <Label resid="Whitlock.Label"/>
                <Icon>
                  <bt:Image size="16" resid="Icon.16"/>
                  <bt:Image size="32" resid="Icon.32"/>
                  <bt:Image size="80" resid="Icon.80"/>
                </Icon>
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
                    <TaskpaneId>Whitlock.Pane</TaskpaneId>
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
        <bt:Url id="Pane.Url" DefaultValue="${base}/word"/>
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="Whitlock.Label" DefaultValue="Whitlock"/>
      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="Whitlock.Tip" DefaultValue="Open Whitlock next to this document."/>
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>
`;
}

export function GET(req: Request) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  return new Response(xml(base), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": 'attachment; filename="whitlock-word-manifest.xml"' },
  });
}
