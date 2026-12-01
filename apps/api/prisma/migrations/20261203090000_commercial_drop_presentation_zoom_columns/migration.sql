-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- UAT 7.6: presentation meetings keep only the platform and the link PMCM pastes; P.R.I.S.M no longer creates Zoom
-- meetings. A meeting still waiting for a time keeps its pasted link; one that asked for a Zoom meeting and has no link
-- books normally, and the booking notice says PMCM will send the link.
-- AlterTable
ALTER TABLE "commercial"."presentation_meetings" DROP COLUMN "create_zoom_meeting",
DROP COLUMN "zoom_meeting_id";
