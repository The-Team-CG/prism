-- UAT 8.1 (SUP-1): PMCM's definitive list of supplier service categories, with short names, in alphabetical order.
-- Categories PMCM already had keep their ids, so their suppliers, quotes, reviews and applications stay attached
-- under the new name. Categories that are not on the list are folded into a listed one and removed, so they show
-- nowhere in PRISM. Running this again changes nothing.
-- prism-owner: commercial
-- prism-kind: data
-- prism-risk: high

-- Add the categories this database does not have yet.
INSERT INTO commercial.supplier_categories (id, slug, name, sort_order, active, acceptable_min, acceptable_max)
VALUES
  ('supcat_accounting', 'accounting', 'Accounting', 1, true, NULL, NULL),
  ('supcat_balloons', 'balloons', 'Balloons', 2, true, NULL, NULL),
  ('supcat_booth_fabrication', 'booth-fabrication', 'Booth Fabrication', 3, true, NULL, NULL),
  ('supcat_marshals', 'marshals', 'Bouncers & Marshals', 4, true, NULL, NULL),
  ('supcat_carts', 'carts', 'Carts', 5, true, NULL, NULL),
  ('supcat_food_beverages', 'catering', 'Catering', 6, true, 140000, 220000),
  ('supcat_crew_meals', 'crew-meals', 'Crew Meals', 7, true, NULL, NULL),
  ('supcat_fb_manager', 'fb-manager', 'FB Manager', 8, true, NULL, NULL),
  ('supcat_travel', 'travel', 'Flights & Travel', 9, true, NULL, NULL),
  ('supcat_florist', 'florist', 'Florist', 10, true, NULL, NULL),
  ('supcat_giveaways', 'giveaways', 'Giveaways & Souvenirs', 11, true, NULL, NULL),
  ('supcat_graphic_design', 'graphic-design', 'Graphic Design', 12, true, NULL, NULL),
  ('supcat_grazing_table', 'grazing-table', 'Grazing Table', 13, true, NULL, NULL),
  ('supcat_hospitals', 'hospitals', 'Hospital Contacts', 14, true, NULL, NULL),
  ('supcat_influencers', 'influencers', 'Influencers & Creators', 15, true, NULL, NULL),
  ('supcat_letter_standees', 'letter-standees', 'Letter Standees', 16, true, NULL, NULL),
  ('supcat_live_streaming', 'live-streaming', 'Live Streaming', 17, true, NULL, NULL),
  ('supcat_logistics', 'logistics-delivery', 'Logistics & Delivery', 18, true, 30000, 70000),
  ('supcat_media', 'media', 'Media', 19, true, NULL, NULL),
  ('supcat_medics', 'medics', 'Medics & Emergency', 20, true, NULL, NULL),
  ('supcat_mobile_bar', 'mobile-bar', 'Mobile Bar', 21, true, NULL, NULL),
  ('supcat_outdoor', 'outdoor', 'Outdoor Equipment', 22, true, NULL, NULL),
  ('supcat_documentation', 'photo-video', 'Photo & Video', 23, true, 65000, 120000),
  ('supcat_photo_booth', 'photo-booth', 'Photo Booth', 24, true, NULL, NULL),
  ('supcat_printing', 'printing', 'Printing', 25, true, NULL, NULL),
  ('supcat_production', 'production', 'Production', 26, true, 180000, 280000),
  ('supcat_digital_registration', 'digital-registration', 'Registration & Kiosks', 27, true, 45000, 90000),
  ('supcat_resorts', 'resorts', 'Resorts & Getaways', 28, true, NULL, NULL),
  ('supcat_screens', 'screens', 'Screens & Projectors', 29, true, NULL, NULL),
  ('supcat_security', 'security', 'Security', 30, true, NULL, NULL),
  ('supcat_talents', 'talents', 'Talents', 31, true, 50000, 120000),
  ('supcat_teleprompter', 'teleprompter', 'Teleprompter', 32, true, NULL, NULL),
  ('supcat_transport', 'transport', 'Transport Rentals', 33, true, NULL, NULL),
  ('supcat_awards', 'awards', 'Trophies & Awards', 34, true, NULL, NULL),
  ('supcat_venue_styling', 'venue-styling', 'Venue Styling', 35, true, NULL, NULL),
  ('supcat_venues', 'venues', 'Venues', 36, true, NULL, NULL),
  ('supcat_website_manager', 'website-manager', 'Website Manager', 37, true, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Rename and reorder the categories that were already here; their price ranges stay as PMCM set them.
UPDATE commercial.supplier_categories SET slug = 'accounting', name = 'Accounting', sort_order = 1, active = true WHERE id = 'supcat_accounting';
UPDATE commercial.supplier_categories SET slug = 'balloons', name = 'Balloons', sort_order = 2, active = true WHERE id = 'supcat_balloons';
UPDATE commercial.supplier_categories SET slug = 'booth-fabrication', name = 'Booth Fabrication', sort_order = 3, active = true WHERE id = 'supcat_booth_fabrication';
UPDATE commercial.supplier_categories SET slug = 'marshals', name = 'Bouncers & Marshals', sort_order = 4, active = true WHERE id = 'supcat_marshals';
UPDATE commercial.supplier_categories SET slug = 'carts', name = 'Carts', sort_order = 5, active = true WHERE id = 'supcat_carts';
UPDATE commercial.supplier_categories SET slug = 'catering', name = 'Catering', sort_order = 6, active = true WHERE id = 'supcat_food_beverages';
UPDATE commercial.supplier_categories SET slug = 'crew-meals', name = 'Crew Meals', sort_order = 7, active = true WHERE id = 'supcat_crew_meals';
UPDATE commercial.supplier_categories SET slug = 'fb-manager', name = 'FB Manager', sort_order = 8, active = true WHERE id = 'supcat_fb_manager';
UPDATE commercial.supplier_categories SET slug = 'travel', name = 'Flights & Travel', sort_order = 9, active = true WHERE id = 'supcat_travel';
UPDATE commercial.supplier_categories SET slug = 'florist', name = 'Florist', sort_order = 10, active = true WHERE id = 'supcat_florist';
UPDATE commercial.supplier_categories SET slug = 'giveaways', name = 'Giveaways & Souvenirs', sort_order = 11, active = true WHERE id = 'supcat_giveaways';
UPDATE commercial.supplier_categories SET slug = 'graphic-design', name = 'Graphic Design', sort_order = 12, active = true WHERE id = 'supcat_graphic_design';
UPDATE commercial.supplier_categories SET slug = 'grazing-table', name = 'Grazing Table', sort_order = 13, active = true WHERE id = 'supcat_grazing_table';
UPDATE commercial.supplier_categories SET slug = 'hospitals', name = 'Hospital Contacts', sort_order = 14, active = true WHERE id = 'supcat_hospitals';
UPDATE commercial.supplier_categories SET slug = 'influencers', name = 'Influencers & Creators', sort_order = 15, active = true WHERE id = 'supcat_influencers';
UPDATE commercial.supplier_categories SET slug = 'letter-standees', name = 'Letter Standees', sort_order = 16, active = true WHERE id = 'supcat_letter_standees';
UPDATE commercial.supplier_categories SET slug = 'live-streaming', name = 'Live Streaming', sort_order = 17, active = true WHERE id = 'supcat_live_streaming';
UPDATE commercial.supplier_categories SET slug = 'logistics-delivery', name = 'Logistics & Delivery', sort_order = 18, active = true WHERE id = 'supcat_logistics';
UPDATE commercial.supplier_categories SET slug = 'media', name = 'Media', sort_order = 19, active = true WHERE id = 'supcat_media';
UPDATE commercial.supplier_categories SET slug = 'medics', name = 'Medics & Emergency', sort_order = 20, active = true WHERE id = 'supcat_medics';
UPDATE commercial.supplier_categories SET slug = 'mobile-bar', name = 'Mobile Bar', sort_order = 21, active = true WHERE id = 'supcat_mobile_bar';
UPDATE commercial.supplier_categories SET slug = 'outdoor', name = 'Outdoor Equipment', sort_order = 22, active = true WHERE id = 'supcat_outdoor';
UPDATE commercial.supplier_categories SET slug = 'photo-video', name = 'Photo & Video', sort_order = 23, active = true WHERE id = 'supcat_documentation';
UPDATE commercial.supplier_categories SET slug = 'photo-booth', name = 'Photo Booth', sort_order = 24, active = true WHERE id = 'supcat_photo_booth';
UPDATE commercial.supplier_categories SET slug = 'printing', name = 'Printing', sort_order = 25, active = true WHERE id = 'supcat_printing';
UPDATE commercial.supplier_categories SET slug = 'production', name = 'Production', sort_order = 26, active = true WHERE id = 'supcat_production';
UPDATE commercial.supplier_categories SET slug = 'digital-registration', name = 'Registration & Kiosks', sort_order = 27, active = true WHERE id = 'supcat_digital_registration';
UPDATE commercial.supplier_categories SET slug = 'resorts', name = 'Resorts & Getaways', sort_order = 28, active = true WHERE id = 'supcat_resorts';
UPDATE commercial.supplier_categories SET slug = 'screens', name = 'Screens & Projectors', sort_order = 29, active = true WHERE id = 'supcat_screens';
UPDATE commercial.supplier_categories SET slug = 'security', name = 'Security', sort_order = 30, active = true WHERE id = 'supcat_security';
UPDATE commercial.supplier_categories SET slug = 'talents', name = 'Talents', sort_order = 31, active = true WHERE id = 'supcat_talents';
UPDATE commercial.supplier_categories SET slug = 'teleprompter', name = 'Teleprompter', sort_order = 32, active = true WHERE id = 'supcat_teleprompter';
UPDATE commercial.supplier_categories SET slug = 'transport', name = 'Transport Rentals', sort_order = 33, active = true WHERE id = 'supcat_transport';
UPDATE commercial.supplier_categories SET slug = 'awards', name = 'Trophies & Awards', sort_order = 34, active = true WHERE id = 'supcat_awards';
UPDATE commercial.supplier_categories SET slug = 'venue-styling', name = 'Venue Styling', sort_order = 35, active = true WHERE id = 'supcat_venue_styling';
UPDATE commercial.supplier_categories SET slug = 'venues', name = 'Venues', sort_order = 36, active = true WHERE id = 'supcat_venues';
UPDATE commercial.supplier_categories SET slug = 'website-manager', name = 'Website Manager', sort_order = 37, active = true WHERE id = 'supcat_website_manager';

-- Fold the categories PMCM dropped into the closest listed one. A quote round keeps its number unless the event
-- already has that round in the new category; then it moves past every existing round so none collide.
-- Technicals (LED, lights and sound) moves into Production.
UPDATE commercial.suppliers SET category_id = 'supcat_production' WHERE category_id = 'supcat_technicals';
UPDATE commercial.supplier_applications SET category_id = 'supcat_production' WHERE category_id = 'supcat_technicals';
UPDATE commercial.quote_requests SET category_id = 'supcat_production' WHERE category_id = 'supcat_technicals';
UPDATE commercial.quotes SET category_id = 'supcat_production' WHERE category_id = 'supcat_technicals';
UPDATE commercial.quote_rounds SET category_id = 'supcat_production'
WHERE category_id = 'supcat_technicals'
  AND (event_id, round_number) NOT IN (SELECT event_id, round_number FROM commercial.quote_rounds WHERE category_id = 'supcat_production');
UPDATE commercial.quote_rounds
SET category_id = 'supcat_production',
    round_number = round_number + (SELECT COALESCE(MAX(round_number), 0) FROM commercial.quote_rounds WHERE category_id = 'supcat_production')
WHERE category_id = 'supcat_technicals';
UPDATE commercial.supplier_gap_acknowledgements SET category_id = 'supcat_production'
WHERE category_id = 'supcat_technicals'
  AND event_id NOT IN (SELECT event_id FROM commercial.supplier_gap_acknowledgements WHERE category_id = 'supcat_production');
DELETE FROM commercial.supplier_gap_acknowledgements WHERE category_id = 'supcat_technicals';
UPDATE commercial.supplier_review_dimensions SET category_id = 'supcat_production'
WHERE category_id = 'supcat_technicals'
  AND slug NOT IN (SELECT slug FROM commercial.supplier_review_dimensions WHERE category_id = 'supcat_production');

-- Program and Manpower (hosts, ushers, crew) moves into Talents.
UPDATE commercial.suppliers SET category_id = 'supcat_talents' WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.supplier_applications SET category_id = 'supcat_talents' WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.quote_requests SET category_id = 'supcat_talents' WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.quotes SET category_id = 'supcat_talents' WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.quote_rounds SET category_id = 'supcat_talents'
WHERE category_id = 'supcat_program_manpower'
  AND (event_id, round_number) NOT IN (SELECT event_id, round_number FROM commercial.quote_rounds WHERE category_id = 'supcat_talents');
UPDATE commercial.quote_rounds
SET category_id = 'supcat_talents',
    round_number = round_number + (SELECT COALESCE(MAX(round_number), 0) FROM commercial.quote_rounds WHERE category_id = 'supcat_talents')
WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.supplier_gap_acknowledgements SET category_id = 'supcat_talents'
WHERE category_id = 'supcat_program_manpower'
  AND event_id NOT IN (SELECT event_id FROM commercial.supplier_gap_acknowledgements WHERE category_id = 'supcat_talents');
DELETE FROM commercial.supplier_gap_acknowledgements WHERE category_id = 'supcat_program_manpower';
UPDATE commercial.supplier_review_dimensions SET category_id = 'supcat_talents'
WHERE category_id = 'supcat_program_manpower'
  AND slug NOT IN (SELECT slug FROM commercial.supplier_review_dimensions WHERE category_id = 'supcat_talents');

-- Quotes and quote requests keep a copy of their category's name: refresh it from the category they belong to.
UPDATE commercial.quote_requests
SET category = (SELECT name FROM commercial.supplier_categories WHERE id = category_id)
WHERE category_id IN (SELECT id FROM commercial.supplier_categories);
UPDATE commercial.quotes
SET category = (SELECT name FROM commercial.supplier_categories WHERE id = category_id)
WHERE category_id IN (SELECT id FROM commercial.supplier_categories);

-- Rows that only carry a typed category name get the listed name in place of an old one.
UPDATE commercial.quote_requests SET category = 'Production' WHERE category = 'Technicals';
UPDATE commercial.quote_requests SET category = 'Talents' WHERE category = 'Program and Manpower';
UPDATE commercial.quote_requests SET category = 'Photo & Video' WHERE category = 'Documentation';
UPDATE commercial.quote_requests SET category = 'Catering' WHERE category = 'Food and Beverages';
UPDATE commercial.quote_requests SET category = 'Registration & Kiosks' WHERE category = 'Digital Registration';
UPDATE commercial.quote_requests SET category = 'Logistics & Delivery' WHERE category = 'Logistics';
UPDATE commercial.quotes SET category = 'Production' WHERE category = 'Technicals';
UPDATE commercial.quotes SET category = 'Talents' WHERE category = 'Program and Manpower';
UPDATE commercial.quotes SET category = 'Photo & Video' WHERE category = 'Documentation';
UPDATE commercial.quotes SET category = 'Catering' WHERE category = 'Food and Beverages';
UPDATE commercial.quotes SET category = 'Registration & Kiosks' WHERE category = 'Digital Registration';
UPDATE commercial.quotes SET category = 'Logistics & Delivery' WHERE category = 'Logistics';
UPDATE commercial.cost_estimate_lines SET category = 'Production' WHERE category = 'Technicals';
UPDATE commercial.cost_estimate_lines SET category = 'Talents' WHERE category = 'Program and Manpower';
UPDATE commercial.cost_estimate_lines SET category = 'Photo & Video' WHERE category = 'Documentation';
UPDATE commercial.cost_estimate_lines SET category = 'Catering' WHERE category = 'Food and Beverages';
UPDATE commercial.cost_estimate_lines SET category = 'Registration & Kiosks' WHERE category = 'Digital Registration';
UPDATE commercial.cost_estimate_lines SET category = 'Logistics & Delivery' WHERE category = 'Logistics';
UPDATE commercial.client_owned_suppliers SET category = 'Production' WHERE category = 'Technicals';
UPDATE commercial.client_owned_suppliers SET category = 'Talents' WHERE category = 'Program and Manpower';
UPDATE commercial.client_owned_suppliers SET category = 'Photo & Video' WHERE category = 'Documentation';
UPDATE commercial.client_owned_suppliers SET category = 'Catering' WHERE category = 'Food and Beverages';
UPDATE commercial.client_owned_suppliers SET category = 'Registration & Kiosks' WHERE category = 'Digital Registration';
UPDATE commercial.client_owned_suppliers SET category = 'Logistics & Delivery' WHERE category = 'Logistics';

-- Remove every category not on PMCM's list once nothing points at it. One still in use (only possible for a category
-- this migration does not know about) is hidden instead, so it is never offered.
DELETE FROM commercial.supplier_categories
WHERE id NOT IN ('supcat_accounting', 'supcat_balloons', 'supcat_booth_fabrication', 'supcat_marshals', 'supcat_carts', 'supcat_food_beverages', 'supcat_crew_meals', 'supcat_fb_manager', 'supcat_travel', 'supcat_florist', 'supcat_giveaways', 'supcat_graphic_design', 'supcat_grazing_table', 'supcat_hospitals', 'supcat_influencers', 'supcat_letter_standees', 'supcat_live_streaming', 'supcat_logistics', 'supcat_media', 'supcat_medics', 'supcat_mobile_bar', 'supcat_outdoor', 'supcat_documentation', 'supcat_photo_booth', 'supcat_printing', 'supcat_production', 'supcat_digital_registration', 'supcat_resorts', 'supcat_screens', 'supcat_security', 'supcat_talents', 'supcat_teleprompter', 'supcat_transport', 'supcat_awards', 'supcat_venue_styling', 'supcat_venues', 'supcat_website_manager')
  AND id NOT IN (SELECT category_id FROM commercial.suppliers)
  AND id NOT IN (SELECT category_id FROM commercial.quote_rounds)
  AND id NOT IN (SELECT category_id FROM commercial.supplier_review_dimensions)
  AND id NOT IN (SELECT category_id FROM commercial.quote_requests WHERE category_id IS NOT NULL)
  AND id NOT IN (SELECT category_id FROM commercial.quotes WHERE category_id IS NOT NULL)
  AND id NOT IN (SELECT category_id FROM commercial.supplier_applications WHERE category_id IS NOT NULL);
UPDATE commercial.supplier_categories
SET active = false
WHERE id NOT IN ('supcat_accounting', 'supcat_balloons', 'supcat_booth_fabrication', 'supcat_marshals', 'supcat_carts', 'supcat_food_beverages', 'supcat_crew_meals', 'supcat_fb_manager', 'supcat_travel', 'supcat_florist', 'supcat_giveaways', 'supcat_graphic_design', 'supcat_grazing_table', 'supcat_hospitals', 'supcat_influencers', 'supcat_letter_standees', 'supcat_live_streaming', 'supcat_logistics', 'supcat_media', 'supcat_medics', 'supcat_mobile_bar', 'supcat_outdoor', 'supcat_documentation', 'supcat_photo_booth', 'supcat_printing', 'supcat_production', 'supcat_digital_registration', 'supcat_resorts', 'supcat_screens', 'supcat_security', 'supcat_talents', 'supcat_teleprompter', 'supcat_transport', 'supcat_awards', 'supcat_venue_styling', 'supcat_venues', 'supcat_website_manager');
