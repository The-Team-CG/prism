-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- AlterTable: the supplier application form groups PMCM's categories under a heading and lists only the ones
-- a business can apply for. PMCM's directory still shows every active category.
ALTER TABLE "commercial"."supplier_categories" ADD COLUMN "group_key" TEXT;
ALTER TABLE "commercial"."supplier_categories" ADD COLUMN "open_to_applications" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "commercial"."supplier_categories" ADD CONSTRAINT "supplier_categories_group_key_check" CHECK (
  "group_key" IS NULL OR "group_key" IN ('food-drink', 'styling-decor', 'sound-screens', 'photo-media', 'print-build', 'people-safety', 'travel-places')
);

UPDATE "commercial"."supplier_categories" SET "group_key" = 'food-drink'
WHERE "id" IN ('supcat_food_beverages', 'supcat_crew_meals', 'supcat_grazing_table', 'supcat_mobile_bar');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'styling-decor'
WHERE "id" IN ('supcat_balloons', 'supcat_florist', 'supcat_venue_styling', 'supcat_letter_standees');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'sound-screens'
WHERE "id" IN ('supcat_production', 'supcat_screens', 'supcat_teleprompter', 'supcat_live_streaming');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'photo-media'
WHERE "id" IN ('supcat_documentation', 'supcat_photo_booth', 'supcat_media', 'supcat_influencers', 'supcat_graphic_design');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'print-build'
WHERE "id" IN ('supcat_printing', 'supcat_booth_fabrication', 'supcat_giveaways', 'supcat_awards');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'people-safety'
WHERE "id" IN ('supcat_talents', 'supcat_security', 'supcat_marshals', 'supcat_medics', 'supcat_digital_registration');
UPDATE "commercial"."supplier_categories" SET "group_key" = 'travel-places'
WHERE "id" IN ('supcat_venues', 'supcat_resorts', 'supcat_travel', 'supcat_transport', 'supcat_logistics', 'supcat_carts', 'supcat_outdoor');

-- PMCM's own contacts and roles, not businesses that apply.
UPDATE "commercial"."supplier_categories" SET "open_to_applications" = false
WHERE "id" IN ('supcat_accounting', 'supcat_hospitals', 'supcat_fb_manager', 'supcat_website_manager');
