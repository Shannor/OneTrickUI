#!/usr/bin/env bash
set -euo pipefail

branch="${1:?Expected a preview branch}"
url="${2:?Expected the deployed UI URL}"
: "${PROJECT:?}" "${REGION:?}" "${IAP_REVIEWER_EMAIL:?}"
[[ "$IAP_REVIEWER_EMAIL" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]

slug="$(node scripts/ui-preview.mjs name "$branch")"
service="onetrickui-$slug"
location=(--project="$PROJECT" --region="$REGION")
details="$(gcloud run services describe "$service" "${location[@]}" --format=json)"
project_number="$(jq -er --arg service "$service" --arg url "$url" '
  select(.metadata.name == $service and .status.url == $url)
  | .metadata.namespace | select(test("^[0-9]+$"))
' <<< "$details")"
previous_iap="$(jq -r '.metadata.annotations["run.googleapis.com/iap-enabled"] // "false"' <<< "$details")"

# The gcloud IAP commands look up project metadata before addressing the service.
iap_resource="https://iap.googleapis.com/v1/projects/$project_number/iap_web/cloud_run-$REGION/services/$service"
access_token="$(gcloud auth print-access-token)"
reviewer="user:$IAP_REVIEWER_EMAIL"
reviewer_role="roles/iap.httpsResourceAccessor"

iap_policy_request() {
  printf 'Authorization: Bearer %s\n' "$access_token" |
    curl --silent --show-error --fail --max-time 30 --header @- \
      --header 'Content-Type: application/json' --data-binary "$2" "$iap_resource:$1"
}

verify_iap_policy() {
  jq -e 'all(.bindings[]?.members[]?; . != "allUsers" and . != "allAuthenticatedUsers")' <<< "$1" >/dev/null
}

has_reviewer() {
  jq -e --arg role "$reviewer_role" --arg member "$reviewer" '
    any(.bindings[]?; .role == $role and .condition == null
      and any(.members[]; ascii_downcase == ($member | ascii_downcase)))
  ' <<< "$1" >/dev/null
}

policy="$(iap_policy_request getIamPolicy '{"options":{"requestedPolicyVersion":3}}')"
verify_iap_policy "$policy"
gcloud run services add-iam-policy-binding "$service" "${location[@]}" \
  --member="serviceAccount:service-$project_number@gcp-sa-iap.iam.gserviceaccount.com" \
  --role=roles/run.invoker --quiet >/dev/null
if ! has_reviewer "$policy"; then
  update="$(jq -ec --arg role "$reviewer_role" --arg member "$reviewer" '
    select(.etag | type == "string" and length > 0)
    | .version = 3
    | if any(.bindings[]?; .role == $role and .condition == null) then
        (.bindings[] | select(.role == $role and .condition == null) | .members) += [$member]
      else
        .bindings += [{role: $role, members: [$member]}]
      end
    | {policy: .}
  ' <<< "$policy")"
  policy="$(iap_policy_request setIamPolicy "$update")"
  verify_iap_policy "$policy"
  has_reviewer "$policy"
fi

if [[ "$previous_iap" != true ]]; then
  gcloud run services update "$service" "${location[@]}" --iap --quiet >/dev/null
fi

for attempt in 1 2 3 4 5; do
  redirect="$(curl --silent --show-error --max-time 15 --output /dev/null \
    --write-out '%{redirect_url}' "$url/login")" || redirect=''
  if [[ "$redirect" == https://accounts.google.com/* ]]; then
    exit 0
  fi
  if [[ "$attempt" != 5 ]]; then
    sleep 3
  fi
done

if [[ "$previous_iap" != true ]]; then
  gcloud run services update "$service" "${location[@]}" --no-iap --quiet >/dev/null
fi
echo "::error::Preview IAP did not redirect to Google sign-in. Check the project's IAP OAuth setup." >&2
exit 1
