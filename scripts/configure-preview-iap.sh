#!/usr/bin/env bash
set -euo pipefail

branch="${1:?Expected a preview branch}"
url="${2:?Expected the deployed UI URL}"
: "${PROJECT:?}" "${REGION:?}" "${IAP_REVIEWER_EMAIL:?}"
[[ "$IAP_REVIEWER_EMAIL" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]

slug="$(node scripts/ui-preview.mjs name "$branch")"
service="onetrickui-$slug"
location=(--project="$PROJECT" --region="$REGION")
iap_resource=("${location[@]}" --resource-type=cloud-run --service="$service")
details="$(gcloud run services describe "$service" "${location[@]}" --format=json)"
project_number="$(jq -er --arg service "$service" --arg url "$url" '
  select(.metadata.name == $service and .status.url == $url)
  | .metadata.namespace | select(test("^[0-9]+$"))
' <<< "$details")"
previous_iap="$(jq -r '.metadata.annotations["run.googleapis.com/iap-enabled"] // "false"' <<< "$details")"

verify_iap_policy() {
  local policy
  policy="$(gcloud iap web get-iam-policy "${iap_resource[@]}" --format=json)" || return
  jq -e 'all(.bindings[]?.members[]?; . != "allUsers" and . != "allAuthenticatedUsers")' <<< "$policy" >/dev/null
}

verify_iap_policy
gcloud run services add-iam-policy-binding "$service" "${location[@]}" \
  --member="serviceAccount:service-$project_number@gcp-sa-iap.iam.gserviceaccount.com" \
  --role=roles/run.invoker --quiet >/dev/null
gcloud iap web add-iam-policy-binding "${iap_resource[@]}" \
  --member="user:$IAP_REVIEWER_EMAIL" --role=roles/iap.httpsResourceAccessor --quiet >/dev/null
verify_iap_policy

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
