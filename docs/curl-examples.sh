#!/usr/bin/env bash
# cURL walk-through against a running stack seeded with `npm run seed` (docker compose does this).
# Usage: BASE=http://localhost:3000 bash docs/curl-examples.sh
# Dates are fixed in 2027 (2027-03-01 is a Monday) so the output is reproducible; the API rejects past arrivals.
# NOTE: after 2027-03-01 these dates are in the past. Then move every date below to a future Monday/Tuesday.
# Re-runnable: the booking is cancelled at the end and the Idempotency-Key is unique per run.
BASE=${BASE:-http://localhost:3000}
KEY="demo-$(date +%s)"

HANOI=11111111-1111-4111-8111-000000000001
AN=66666666-6666-4666-8666-000000000001
AN_SEDAN=77777777-7777-4777-8777-000000000001
BINH=66666666-6666-4666-8666-000000000002
BINH_EV=77777777-7777-4777-8777-000000000003
OIL=33333333-3333-4333-8333-000000000001
ALIGN=33333333-3333-4333-8333-000000000003
EV_CHECK=33333333-3333-4333-8333-000000000004

# call METHOD PATH [extra curl args...]: prints "HTTP <status>" and the body; sets BODY.
call() {
  local out; out=$(curl -s -w '\n%{http_code}' -X "$@")
  BODY=${out%$'\n'*}
  echo "HTTP ${out##*$'\n'}"; echo "$BODY"; echo
}
JSON='Content-Type: application/json'
BOOK="{\"dealershipId\":\"$HANOI\",\"customerId\":\"$AN\",\"vehicleId\":\"$AN_SEDAN\",\"serviceTypeIds\":[\"$OIL\",\"$ALIGN\"],\"arrivalAt\":\"2027-03-01T08:00:00+07:00\"}"

echo "# 1. Book oil change + alignment, Monday 08:00 (expect 201)"
call POST "$BASE/appointments" -H "$JSON" -H "Idempotency-Key: $KEY" -d "$BOOK"
ID=$(echo "$BODY" | sed -n 's/.*"data":{"id":"\([^"]*\)".*/\1/p')

echo "# 2. Fetch it (expect 200)"
call GET "$BASE/appointments/$ID"

echo "# 3. List the dealership's day (expect 200)"
call GET "$BASE/appointments?dealershipId=$HANOI&date=2027-03-01"

echo "# 4. Replay with the same Idempotency-Key (expect 200, same id, no new appointment)"
call POST "$BASE/appointments" -H "$JSON" -H "Idempotency-Key: $KEY" -d "$BOOK"

echo "# 5. Same vehicle, overlapping time, no key (expect 409 VEHICLE_ALREADY_BOOKED)"
call POST "$BASE/appointments" -H "$JSON" -d "$BOOK"

echo "# 6. EV battery check at 17:00 cannot finish before the 17:30 close (expect 409 NO_CAPACITY)"
call POST "$BASE/appointments" -H "$JSON" -d "{\"dealershipId\":\"$HANOI\",\"customerId\":\"$BINH\",\"vehicleId\":\"$BINH_EV\",\"serviceTypeIds\":[\"$EV_CHECK\"],\"arrivalAt\":\"2027-03-02T17:00:00+07:00\"}"

echo "# 7. Arrival without a UTC offset (expect 400 VALIDATION_ERROR)"
call POST "$BASE/appointments" -H "$JSON" -d "${BOOK/08:00:00+07:00/08:00:00}"

echo "# 8. Cancel (expect 200, status CANCELLED)"
call POST "$BASE/appointments/$ID/cancel"
