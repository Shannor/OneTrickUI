# UI branch previews

The UI preview workflow builds an existing OneTrickUI branch for review. It deploys a private Cloud Run service with one instance at most and scales to zero when idle. Use the same full branch name in both repositories to pair the UI with the branch backend. If that backend service does not exist, the workflow uses the standing `onetrick-sandbox` service and the `sandbox` database. The workflow requires a ready backend and checks the database on every revision receiving traffic at its service URL.

## Configure GitHub and Google Cloud

1. In OneTrickUI, create a `preview-deploy` GitHub Actions environment. Require a reviewer, restrict deployment to `main`, and protect the workflow and its deployment tooling with branch review. Review the exact candidate SHA in the build summary before approving. Approved branch code runs with the preview runtime identity and can read its attached secrets.
2. Configure Workload Identity Federation for the OneTrickUI repository, the `refs/heads/main` ref, and `.github/workflows/preview.yml`. Grant the federated identity access to a dedicated UI deploy service account. That account needs write access to the preview Artifact Registry repository, permission to list Cloud Run services and backend revisions, permission to deploy and inspect UI preview services and their IAM policies, and permission to act as each provisioned UI preview account. Use a preview project if permissions cannot be scoped away from production.
3. Complete the one-time [IAP OAuth setup](https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run#custom-oauth-client) for the preview project. Enable the IAP API and provision its service agent.
4. Register a Firebase web app in the preview project. Use its public web configuration for the GitHub variables below. Keep the selected named database and its browser access rules in that project.
5. In the `preview-deploy` environment, add the following GitHub variables.

   | Variable                             | Value                                                   |
   | ------------------------------------ | ------------------------------------------------------- |
   | `PREVIEW_PROJECT_ID`                 | Preview Google Cloud project                            |
   | `PREVIEW_REGION`                     | Region containing the sandbox and artifact repository   |
   | `PREVIEW_ARTIFACT_REPOSITORY`        | Preview Docker repository, typically `previews`         |
   | `PREVIEW_WORKLOAD_IDENTITY_PROVIDER` | Full workload identity provider resource name           |
   | `PREVIEW_DEPLOY_SERVICE_ACCOUNT`     | UI deploy account email                                 |
   | `PREVIEW_FIREBASE_API_KEY`           | Public API key from the preview Firebase web app        |
   | `PREVIEW_FIREBASE_APP_ID`            | App ID from the preview Firebase web app                |
   | `PREVIEW_IAP_REVIEWER_EMAIL`         | Google account authorized to review preview UIs        |
   | `PREVIEW_DEV_USER_ID`                | Fixture user ID available in the sandbox being reviewed |

### Provision each branch

From the trusted workflow checkout, use the full UI branch name to derive its runtime account ID.

```sh
account_id="$(node scripts/ui-preview.mjs account "$BRANCH")"
runtime_account="$account_id@$PREVIEW_PROJECT_ID.iam.gserviceaccount.com"
```

1. Create that service account in the preview project. Grant the workflow deploy account `roles/iam.serviceAccountUser` on this account. Keep the UI account separate from other UI branches and backend service accounts.
2. Grant this account `roles/run.invoker` on exactly its selected backend, either the matching preview or `onetrick-sandbox`. Remove the old service binding before switching targets. Do not grant project-level Invoker or Firestore access to the account.
3. Create a Secret Manager secret named `$account_id-session` with a unique per-branch value. Grant the runtime account Secret Accessor on this secret. The deploy job attaches it by reference.
4. Pre-create the private Cloud Run service named `onetrickui-$(node scripts/ui-preview.mjs name "$BRANCH")`. Scope the workflow's Cloud Run update and IAM policy permissions to that exact service. On the corresponding IAP service resource, grant the deploy identity a custom role containing only `iap.webServices.getIamPolicy` and `iap.webServices.setIamPolicy`. Keep these roles off the project, production services, and backend services.
5. Ensure the preview project has no inherited public Cloud Run access. The workflow rejects existing UI services with broad service-level grants or a disabled Invoker IAM check before deploying and verifies both again afterward.

## Deploy and review

Run **UI preview** from GitHub Actions on `main` with the branch input or apply the `preview` label to a same-repository PR targeting `main`. Subsequent pushes to a labeled PR build the new head commit. Review the candidate SHA and approve the deployment. The workflow summary and the PR comment for labeled runs show the URL, API service, and database.

PR events run credential-free request jobs. The receiving workflows on `main` verify the request job and current PR with GitHub before deploying or relaying cleanup. After approval, the deploy job verifies the commit and label again before authenticating to Google Cloud.

When a verified backend deployment requests this workflow with `pair_backend`, the branch input identifies the backend and the named sandbox. The build uses the commit at the matching UI branch when it exists, or the UI `main` commit otherwise. The deployment requires the matching backend to be ready and serving the named sandbox. Provision the UI service and grant its runtime account Invoker on that backend before approving. The IAP sign-in link appears in the UI workflow summary after deployment.

The workflow enables IAP on the branch UI service, grants the IAP service agent Cloud Run Invoker on that service, and grants the configured reviewer IAP access there. It publishes the browser URL after verifying the Google sign-in redirect. If the OAuth setup is incomplete and the workflow just enabled IAP, it restores the service's prior authentication mode.

Open the published `/login` URL, and sign in with the authorized Google account. The UI verifies the signed IAP assertion for that service and opens the configured seeded profile. Confirm that the badge identifies the expected backend and database. When a matching backend becomes available, update the branch runtime account's Invoker grant before redeploying. Recheck pairing after backend rollbacks or traffic migrations.

With the OT-81 fixture dataset in the sandbox, open the floating **Preview** badge and choose an account under **Test as**. The preview opens that account's profile with owner controls. Use the same menu to switch back to Preview Guardian.

## Remove a preview

Closing a same-repository PR with the `preview` label or removing that label requests the backend **Preview cleanup** workflow for the full branch name. The backend workflow checks both repositories before deleting shared resources and requires approval. It keeps the preview if a labeled PR or pending preview deployment still needs it.

After the backend cleanup workflow is available on `main`, create the OneTrickUI GitHub environment `preview-cleanup-dispatch` and restrict it to `main`. Install a GitHub App on OneTrick with Actions write permissions. Configure its client ID as `PREVIEW_BACKEND_APP_CLIENT_ID` and its private key as the `PREVIEW_BACKEND_APP_PRIVATE_KEY` secret in that environment. The UI relay requests cleanup using GitHub credentials only. Remove the branch runtime account, backend Invoker grant, and session signing secret separately when they are no longer needed.
