-- prism-owner: commercial
-- prism-kind: data
-- prism-risk: medium

-- UAT PRO-4: a quote request's message is now only the note PMCM writes. Clear the sentences P.R.I.S.M used to write
-- for every request ("<client> / <event> quote request." and the confidential-bid line), which only repeated the page title.
UPDATE "commercial"."quote_requests" AS r
SET "message" = ''
FROM "event_lifecycle"."events" AS e
WHERE e."id" = r."event_id"
  AND (
    r."message" = e."client_name" || ' / ' || e."event_name" || ' quote request.'
    OR r."message" = r."category" || ' quote request with event and client details hidden until selection.'
  );
