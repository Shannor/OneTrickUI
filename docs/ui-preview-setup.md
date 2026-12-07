# UI branch previews

The UI preview workflow builds an existing OneTrickUI branch for review. It deploys a private Cloud Run service with one instance at most and scales to zero when idle. Use the same full branch name in both repositories to pair the UI with the branch backend. If that backend service does not exist, the workflow uses the standing `onetrick-sandbox` service and the `sandbox` database. An existing backend that is unready or configured for another database stops deployment.

## Configure GitHub and Google Cloud

1. In OneTrickUI, create a `preview-deploy` GitHub Actions environment. Require a reviewer, restrict deployment to `main`, and protect the workflow and its deployment tooling with branch review. Review the exact candidate SHA in the build summary before approving. Approved branch code runs with the preview runtime identity and can read its attached secrets.
2. Configure Workload Identity Federation for the OneTrickUI repository, the `refs/heads/main` ref, and `.github/workflows/preview.yml`. Grant the federated identity access to a dedicated UI deploy service account. That account needs write access to the preview Artifact Registry repository, permission to list Cloud Run services and deploy and inspect UI preview services and their IAM policies, and permission to act as the dedicated UI runtime service account. Use a preview project if permissions cannot be scoped away from production.
3. Grant the runtime account Cloud Run Invoker on the standing sandbox and each backend service it needs to call. Give it Secret Manager access only to the preview login and session secrets. The UI runtime does not need Firestore IAM. Browser access follows the rules on the selected named database.
4. In the `preview-deploy` environment, add the following GitHub variables.

   | Variable                             | Value                                                   |
   | ------------------------------------ | ------------------------------------------------------- |
   | `PREVIEW_PROJECT_ID`                 | Preview Google Cloud project                            |
   | `PREVIEW_REGION`                     | Region containing the sandbox and artifact repository   |
   | `PREVIEW_ARTIFACT_REPOSITORY`        | Preview Docker repository, typically `previews`         |
   | `PREVIEW_WORKLOAD_IDENTITY_PROVIDER` | Full workload identity provider resource name           |
   | `PREVIEW_DEPLOY_SERVICE_ACCOUNT`     | UI deploy account email                                 |
   | `PREVIEW_UI_RUNTIME_SERVICE_ACCOUNT` | Dedicated UI runtime account email                      |
   | `PREVIEW_LOGIN_TOKEN_SECRET`         | Secret Manager ID for the preview sign-in token         |
   | `PREVIEW_SESSION_SECRET`             | Secret Manager ID for a separate session-signing secret |
   | `PREVIEW_DEV_USER_ID`                | Fixture user ID available in the sandbox being reviewed |

Use distinct secret values. The workflow attaches the secrets to the service by reference. Store and distribute the sign-in token through the authorized secret store.

## Deploy and review

Run **UI preview** from GitHub Actions on `main` with the branch input or apply the `preview` label to a same-repository PR targeting `main`. Subsequent pushes to a labeled PR build the new head commit. Review the candidate SHA and approve the deployment. The workflow summary and the PR comment for labeled runs show the URL, API service, and database.

Grant reviewers `roles/run.invoker` on the exact deployed UI service. Reviewers can open the private service through an authenticated local proxy.

```sh
gcloud run services proxy "$UI_PREVIEW_SERVICE" \
  --project="$PREVIEW_PROJECT_ID" --region="$PREVIEW_REGION" --port=8080
```

Open `http://localhost:8080/login` and enter the preview sign-in token in the form. Confirm the preview badge identifies the expected backend and database, then open the seeded profile. Run the workflow again to pair an existing UI preview after its matching backend is deployed.

## Remove a preview

Use the service name in Cloud Run to remove the branch UI when review is complete. Closing a PR or removing its label does not delete the service. The UI workflow does not manage backend services or databases. Coordinated cleanup, orphan reaping, and direct mobile access remain follow-up work.
