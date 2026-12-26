LIVEPOD - AZURE STATIC WEB APPS
Extract this ZIP to your computer. The website folder contains the complete
approved prototype, including CSS, JavaScript and the images. No build required.

1. In https://portal.azure.com create a Static Web App: choose a subscription,
   resource group, app name, plan, and Deployment source Other (manual).
2. In Overview select Manage deployment token. Keep this token confidential.
3. Install Node.js LTS and run: npm install -g @azure/static-web-apps-cli
4. In PowerShell, cd into the extracted ZIP directory. Use:
   $env:SWA_CLI_DEPLOYMENT_TOKEN = Read-Host "Paste your deployment token"
   swa deploy ./website --env production
   Remove-Item Env:SWA_CLI_DEPLOYMENT_TOKEN
5. Open the generated Azure site URL. The inquiry form remains demo-only:
   it downloads a summary, but does not send/store the inquiry.
6. Add www.thelivepod.com in Static Web Apps > Custom domains, then configure
   your external GoDaddy DNS according to the values Azure provides.
   Keep Microsoft 365 MX, TXT and autodiscover records intact.

Official references:
https://learn.microsoft.com/azure/static-web-apps/static-web-apps-cli
https://learn.microsoft.com/azure/static-web-apps/custom-domain-external
https://learn.microsoft.com/azure/static-web-apps/apex-domain-external
