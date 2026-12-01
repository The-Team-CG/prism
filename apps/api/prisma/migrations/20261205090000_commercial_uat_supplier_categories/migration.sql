-- UAT 8.1 (SUP-1): PMCM's list of supplier service categories, with short names. Categories PMCM already had keep
-- their ids, so their suppliers, quotes, reviews and applications stay attached under the new name.
-- prism-owner: commercial
-- prism-kind: data
-- prism-risk: medium

-- Add the categories this database does not have yet.
INSERT INTO commercial.supplier_categories (id, slug, name, sort_order, active, acceptable_min, acceptable_max)
VALUES
  ('supcat_production', 'production', 'Production', 1, true, 180000, 280000),
  ('supcat_documentation', 'photo-video', 'Photo & Video', 2, true, 65000, 120000),
  ('supcat_venue_styling', 'venue-styling', 'Venue Styling', 3, true, NULL, NULL),
  ('supcat_photo_booth', 'photo-booth', 'Photo Booth', 4, true, NULL, NULL),
  ('supcat_florist', 'florist', 'Florist', 5, true, NULL, NULL),
  ('supcat_talents', 'talents', 'Talents', 6, true, 50000, 120000),
  ('supcat_teleprompter', 'teleprompter', 'Teleprompter', 7, true, NULL, NULL),
  ('supcat_screens', 'screens', 'Screens & Projectors', 8, true, NULL, NULL),
  ('supcat_logistics', 'logistics-delivery', 'Logistics & Delivery', 9, true, 30000, 70000),
  ('supcat_crew_meals', 'crew-meals', 'Crew Meals', 10, true, NULL, NULL),
  ('supcat_food_beverages', 'catering', 'Catering', 11, true, 140000, 220000),
  ('supcat_mobile_bar', 'mobile-bar', 'Mobile Bar', 12, true, NULL, NULL),
  ('supcat_grazing_table', 'grazing-table', 'Grazing Table', 13, true, NULL, NULL),
  ('supcat_printing', 'printing', 'Printing', 14, true, NULL, NULL),
  ('supcat_awards', 'awards', 'Trophies & Awards', 15, true, NULL, NULL),
  ('supcat_balloons', 'balloons', 'Balloons', 16, true, NULL, NULL),
  ('supcat_letter_standees', 'letter-standees', 'Letter Standees', 17, true, NULL, NULL),
  ('supcat_giveaways', 'giveaways', 'Giveaways & Souvenirs', 18, true, NULL, NULL),
  ('supcat_carts', 'carts', 'Carts', 19, true, NULL, NULL),
  ('supcat_venues', 'venues', 'Venues', 20, true, NULL, NULL),
  ('supcat_transport', 'transport', 'Transport Rentals', 21, true, NULL, NULL),
  ('supcat_booth_fabrication', 'booth-fabrication', 'Booth Fabrication', 22, true, NULL, NULL),
  ('supcat_graphic_design', 'graphic-design', 'Graphic Design', 23, true, NULL, NULL),
  ('supcat_fb_manager', 'fb-manager', 'FB Manager', 24, true, NULL, NULL),
  ('supcat_website_manager', 'website-manager', 'Website Manager', 25, true, NULL, NULL),
  ('supcat_resorts', 'resorts', 'Resorts & Getaways', 26, true, NULL, NULL),
  ('supcat_travel', 'travel', 'Flights & Travel', 27, true, NULL, NULL),
  ('supcat_security', 'security', 'Security', 28, true, NULL, NULL),
  ('supcat_medics', 'medics', 'Medics & Emergency', 29, true, NULL, NULL),
  ('supcat_marshals', 'marshals', 'Bouncers & Marshals', 30, true, NULL, NULL),
  ('supcat_hospitals', 'hospitals', 'Hospital Contacts', 31, true, NULL, NULL),
  ('supcat_influencers', 'influencers', 'Influencers & Creators', 32, true, NULL, NULL),
  ('supcat_media', 'media', 'Media', 33, true, NULL, NULL),
  ('supcat_outdoor', 'outdoor', 'Outdoor Equipment', 34, true, NULL, NULL),
  ('supcat_live_streaming', 'live-streaming', 'Live Streaming', 35, true, NULL, NULL),
  ('supcat_digital_registration', 'digital-registration', 'Registration & Kiosks', 36, true, 45000, 90000),
  ('supcat_accounting', 'accounting', 'Accounting', 37, true, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Rename and reorder the categories that were already here; their price ranges stay as PMCM set them.
UPDATE commercial.supplier_categories SET slug = 'production', name = 'Production', sort_order = 1, active = true WHERE id = 'supcat_production';
UPDATE commercial.supplier_categories SET slug = 'photo-video', name = 'Photo & Video', sort_order = 2, active = true WHERE id = 'supcat_documentation';
UPDATE commercial.supplier_categories SET slug = 'venue-styling', name = 'Venue Styling', sort_order = 3, active = true WHERE id = 'supcat_venue_styling';
UPDATE commercial.supplier_categories SET slug = 'photo-booth', name = 'Photo Booth', sort_order = 4, active = true WHERE id = 'supcat_photo_booth';
UPDATE commercial.supplier_categories SET slug = 'florist', name = 'Florist', sort_order = 5, active = true WHERE id = 'supcat_florist';
UPDATE commercial.supplier_categories SET slug = 'talents', name = 'Talents', sort_order = 6, active = true WHERE id = 'supcat_talents';
UPDATE commercial.supplier_categories SET slug = 'teleprompter', name = 'Teleprompter', sort_order = 7, active = true WHERE id = 'supcat_teleprompter';
UPDATE commercial.supplier_categories SET slug = 'screens', name = 'Screens & Projectors', sort_order = 8, active = true WHERE id = 'supcat_screens';
UPDATE commercial.supplier_categories SET slug = 'logistics-delivery', name = 'Logistics & Delivery', sort_order = 9, active = true WHERE id = 'supcat_logistics';
UPDATE commercial.supplier_categories SET slug = 'crew-meals', name = 'Crew Meals', sort_order = 10, active = true WHERE id = 'supcat_crew_meals';
UPDATE commercial.supplier_categories SET slug = 'catering', name = 'Catering', sort_order = 11, active = true WHERE id = 'supcat_food_beverages';
UPDATE commercial.supplier_categories SET slug = 'mobile-bar', name = 'Mobile Bar', sort_order = 12, active = true WHERE id = 'supcat_mobile_bar';
UPDATE commercial.supplier_categories SET slug = 'grazing-table', name = 'Grazing Table', sort_order = 13, active = true WHERE id = 'supcat_grazing_table';
UPDATE commercial.supplier_categories SET slug = 'printing', name = 'Printing', sort_order = 14, active = true WHERE id = 'supcat_printing';
UPDATE commercial.supplier_categories SET slug = 'awards', name = 'Trophies & Awards', sort_order = 15, active = true WHERE id = 'supcat_awards';
UPDATE commercial.supplier_categories SET slug = 'balloons', name = 'Balloons', sort_order = 16, active = true WHERE id = 'supcat_balloons';
UPDATE commercial.supplier_categories SET slug = 'letter-standees', name = 'Letter Standees', sort_order = 17, active = true WHERE id = 'supcat_letter_standees';
UPDATE commercial.supplier_categories SET slug = 'giveaways', name = 'Giveaways & Souvenirs', sort_order = 18, active = true WHERE id = 'supcat_giveaways';
UPDATE commercial.supplier_categories SET slug = 'carts', name = 'Carts', sort_order = 19, active = true WHERE id = 'supcat_carts';
UPDATE commercial.supplier_categories SET slug = 'venues', name = 'Venues', sort_order = 20, active = true WHERE id = 'supcat_venues';
UPDATE commercial.supplier_categories SET slug = 'transport', name = 'Transport Rentals', sort_order = 21, active = true WHERE id = 'supcat_transport';
UPDATE commercial.supplier_categories SET slug = 'booth-fabrication', name = 'Booth Fabrication', sort_order = 22, active = true WHERE id = 'supcat_booth_fabrication';
UPDATE commercial.supplier_categories SET slug = 'graphic-design', name = 'Graphic Design', sort_order = 23, active = true WHERE id = 'supcat_graphic_design';
UPDATE commercial.supplier_categories SET slug = 'fb-manager', name = 'FB Manager', sort_order = 24, active = true WHERE id = 'supcat_fb_manager';
UPDATE commercial.supplier_categories SET slug = 'website-manager', name = 'Website Manager', sort_order = 25, active = true WHERE id = 'supcat_website_manager';
UPDATE commercial.supplier_categories SET slug = 'resorts', name = 'Resorts & Getaways', sort_order = 26, active = true WHERE id = 'supcat_resorts';
UPDATE commercial.supplier_categories SET slug = 'travel', name = 'Flights & Travel', sort_order = 27, active = true WHERE id = 'supcat_travel';
UPDATE commercial.supplier_categories SET slug = 'security', name = 'Security', sort_order = 28, active = true WHERE id = 'supcat_security';
UPDATE commercial.supplier_categories SET slug = 'medics', name = 'Medics & Emergency', sort_order = 29, active = true WHERE id = 'supcat_medics';
UPDATE commercial.supplier_categories SET slug = 'marshals', name = 'Bouncers & Marshals', sort_order = 30, active = true WHERE id = 'supcat_marshals';
UPDATE commercial.supplier_categories SET slug = 'hospitals', name = 'Hospital Contacts', sort_order = 31, active = true WHERE id = 'supcat_hospitals';
UPDATE commercial.supplier_categories SET slug = 'influencers', name = 'Influencers & Creators', sort_order = 32, active = true WHERE id = 'supcat_influencers';
UPDATE commercial.supplier_categories SET slug = 'media', name = 'Media', sort_order = 33, active = true WHERE id = 'supcat_media';
UPDATE commercial.supplier_categories SET slug = 'outdoor', name = 'Outdoor Equipment', sort_order = 34, active = true WHERE id = 'supcat_outdoor';
UPDATE commercial.supplier_categories SET slug = 'live-streaming', name = 'Live Streaming', sort_order = 35, active = true WHERE id = 'supcat_live_streaming';
UPDATE commercial.supplier_categories SET slug = 'digital-registration', name = 'Registration & Kiosks', sort_order = 36, active = true WHERE id = 'supcat_digital_registration';
UPDATE commercial.supplier_categories SET slug = 'accounting', name = 'Accounting', sort_order = 37, active = true WHERE id = 'supcat_accounting';

-- Categories not on PMCM's list (Technicals, Program and Manpower) are hidden from applications, the directory filter
-- and quote requests. Their rows stay, so past suppliers and quotes keep their category.
UPDATE commercial.supplier_categories
SET active = false
WHERE id NOT IN ('supcat_production', 'supcat_documentation', 'supcat_venue_styling', 'supcat_photo_booth', 'supcat_florist', 'supcat_talents', 'supcat_teleprompter', 'supcat_screens', 'supcat_logistics', 'supcat_crew_meals', 'supcat_food_beverages', 'supcat_mobile_bar', 'supcat_grazing_table', 'supcat_printing', 'supcat_awards', 'supcat_balloons', 'supcat_letter_standees', 'supcat_giveaways', 'supcat_carts', 'supcat_venues', 'supcat_transport', 'supcat_booth_fabrication', 'supcat_graphic_design', 'supcat_fb_manager', 'supcat_website_manager', 'supcat_resorts', 'supcat_travel', 'supcat_security', 'supcat_medics', 'supcat_marshals', 'supcat_hospitals', 'supcat_influencers', 'supcat_media', 'supcat_outdoor', 'supcat_live_streaming', 'supcat_digital_registration', 'supcat_accounting');
