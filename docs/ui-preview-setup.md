# UI branch previews

The UI preview workflow builds an existing OneTrickUI branch for review. It deploys a private Cloud Run service with one instance at most and scales to zero when idle. Use the same full branch name in both repositories to pair the UI with the branch backend. If that backend service does not exist, the workflow uses the standing `onetrick-sandbox` service and the `sandbox` database. The workflow requires a ready backend and checks the database on every revision receiving traffic at its service URL.

## Configure GitHub and Google Cloud

1. In OneTrickUI, create a `preview-deploy` GitHub Actions environment. Require a reviewer, restrict deployment to `main`, and protect the workflow and its deployment tooling with branch review. Review the exact candidate SHA in the build summary before approving. Approved branch code runs with the preview runtime identity and can read its attached secrets.
2. Configure Workload Identity Federation for the OneTrickUI repository, the `refs/heads/main` ref, and `.github/workflows/preview.yml`. Grant the federated identity access to a dedicated UI deploy service account. That account needs write access to the preview Artifact Registry repository, permission to list Cloud Run services and backend revisions, permission to deploy and inspect UI preview services and their IAM policies, and permission to act as each provisioned UI preview account. Use a preview project if permissions cannot be scoped away from production.
3. Register a Firebase web app in the preview project. Use its public web configuration for the GitHub variables below. Keep the selected named database and its browser access rules in that project.
4. In the `preview-deploy` environment, add the following GitHub variables.

   | Variable                             | Value                                                   |
   | ------------------------------------ | ------------------------------------------------------- |
   | `PREVIEW_PROJECT_ID`                 | Preview Google Cloud project                            |
   | `PREVIEW_REGION`                     | Region containing the sandbox and artifact repository   |
   | `PREVIEW_ARTIFACT_REPOSITORY`        | Preview Docker repository, typically `previews`         |
   | `PREVIEW_WORKLOAD_IDENTITY_PROVIDER` | Full workload identity provider resource name           |
   | `PREVIEW_DEPLOY_SERVICE_ACCOUNT`     | UI deploy account email                                 |
   | `PREVIEW_FIREBASE_API_KEY`           | Public API key from the preview Firebase web app        |
   | `PREVIEW_FIREBASE_APP_ID`            | App ID from the preview Firebase web app                |
   | `PREVIEW_DEV_USER_ID`                | Fixture user ID available in the sandbox being reviewed |

### Provision each branch identity

From the trusted workflow checkout, use the full UI branch name to derive its runtime account ID.

```sh
account_id="$(node scripts/ui-preview.mjs account "$BRANCH")"
runtime_account="$account_id@$PREVIEW_PROJECT_ID.iam.gserviceaccount.com"
```

1. Create that service account in the preview project. Grant the workflow deploy account `roles/iam.serviceAccountUser` on this account. Keep the UI account separate from other UI branches and backend service accounts.
2. Grant this account `roles/run.invoker` on exactly its selected backend, either the matching preview or `onetrick-sandbox`. Remove the old service binding before switching targets. Do not grant project-level Invoker or Firestore access to the account.
3. Create the Secret Manager secrets `$account_id-login` and `$account_id-session` with distinct per-branch values. Grant the runtime account Secret Accessor on just those two secrets. The deploy job attaches them by reference. Share the sign-in token through the authorized secret store.
4. Ensure the preview project has no inherited public Cloud Run access. The workflow rejects existing UI services with broad service-level grants or a disabled Invoker IAM check before deploying and verifies both again afterward.

## Deploy and review

Run **UI preview** from GitHub Actions on `main` with the branch input or apply the `preview` label to a same-repository PR targeting `main`. Subsequent pushes to a labeled PR build the new head commit. Review the candidate SHA and approve the deployment. The workflow summary and the PR comment for labeled runs show the URL, API service, and database.

Grant reviewers `roles/run.invoker` and a custom role containing `run.services.get`, both scoped to the deployed UI service. The proxy reads the service before opening an authenticated local connection.

```sh
gcloud run services proxy "$UI_PREVIEW_SERVICE" \
  --project="$PREVIEW_PROJECT_ID" --region="$PREVIEW_REGION" --port=8080
```

Open `http://localhost:8080/login` and enter the preview sign-in token in the form. Confirm the preview badge identifies the expected backend and database, then open the seeded profile. When a matching backend becomes available, update the branch identity’s Invoker grant before running the workflow again. Recheck pairing after backend rollbacks or traffic migrations.

## Remove a preview

Use the service name in Cloud Run to remove the branch UI when review is complete. Remove that branch’s backend Invoker grant, runtime account, and preview secrets. Closing a PR or removing its label does not delete the service. The UI workflow does not manage backend services or databases. Coordinated cleanup, orphan reaping, and direct mobile access remain follow-up work.
