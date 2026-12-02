-- prism-owner: commercial
-- prism-kind: data
-- prism-risk: medium

-- UAT PRO-4: a quote request's message is now only the note PMCM writes. Clear the sentences P.R.I.S.M used to write
-- for every request ("<client> / <event> quote request." and the confidential-bid line), which only repeated the page title.
-- The event's names live in event-lifecycle, so the first sentence is matched by its shape.
UPDATE "commercial"."quote_requests"
SET "message" = ''
WHERE "message" LIKE '% / % quote request.'
   OR "message" = "category" || ' quote request with event and client details hidden until selection.';
