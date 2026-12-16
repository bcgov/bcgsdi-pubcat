-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

CREATE TABLE pubcat.series_category
(
    series_category_guid                uuid                  not null default gen_random_uuid(),
    title                               text                  not null,
    is_avail_as_public_search_filter    boolean               not null,
    --standard audit columns
    create_timestamp                    timestamptz           not null default now(), 
    update_timestamp                    timestamptz           not null default now(), 
    create_db_user                      varchar(63)           not null default current_user,
    update_db_user                      varchar(63)           not null default current_user,
    --constraints
    constraint series_category_guid_pk primary key (series_category_guid),
    constraint series_category_title_uk UNIQUE (title)
);
comment on table pubcat.series_category is 'A table which is almost exactly a direct copy of the CGKN_METADATA tables from the original publication catalogue MS Access database.  It container metadata about publications in a flattened (de-normalized) form.';
comment on column pubcat.series_category.series_category_guid is 'The primary key uuid';
comment on column pubcat.series_category.title is 'The series category title';
comment on column pubcat.series_category.is_avail_as_public_search_filter is 'A flag indicating whether public-facing software built around this database should make the record available as an option when users search for publications filtered by series category';

CREATE TABLE pubcat.series
(
    series_guid                         uuid                  not null default gen_random_uuid(),
    series_category_guid                uuid,
    title                               text                  not null,
    active_start_timestamp              timestamptz           not null default now(), 
    active_end_timestamp                timestamptz, 
    --standard audit columns
    create_timestamp                    timestamptz           not null default now(), 
    update_timestamp                    timestamptz           not null default now(), 
    create_db_user                      varchar(63)           not null default current_user,
    update_db_user                      varchar(63)           not null default current_user,
    --constraints
    constraint series_guid_pk primary key (series_guid),
    constraint series_title_uk UNIQUE (title),
    constraint series_series_category_guid_fk foreign key (series_category_guid) references pubcat.series_category (series_category_guid)    
);
comment on table pubcat.series is 'A table which is almost exactly a direct copy of the CGKN_METADATA tables from the original publication catalogue MS Access database.  It container metadata about publications in a flattened (de-normalized) form.';
comment on column pubcat.series.series_guid is 'The primary key uuid';
comment on column pubcat.series.series_category_guid is 'A foreign key to the series category that this series is part of';
comment on column pubcat.series.title is 'The series title';
comment on column pubcat.series.active_start_timestamp is 'When the record becomes active';
comment on column pubcat.series.active_end_timestamp is 'When the record ceases to be active';

ALTER TABLE pubcat.publication 
  ADD COLUMN series_guid uuid,
  ADD COLUMN is_public boolean not null default true,
  ADD CONSTRAINT publication_series_fk FOREIGN KEY (series_guid) REFERENCES pubcat.series (series_guid);

ALTER TABLE pubcat.publication_history 
  ADD COLUMN series_guid uuid,
  ADD COLUMN is_public boolean not null default true,
  ADD CONSTRAINT publication_series_fk FOREIGN KEY (series_guid) REFERENCES pubcat.series (series_guid);
comment on column pubcat.publication.series_guid is 'Foreign key to the series that this publication belongs to';
comment on column pubcat.publication.is_public is 'A flag indicating whether the publication record should be visible to the public';

-- ----------------------------------------------------------------------------
-- Schemas
-- ----------------------------------------------------------------------------

-- A new schema is for data products meant to be shared beyond the data custodian 
-- team.  The new schema is to create a clear separation from operational data
-- that is restricted to the data custodian team (those materials are in the 
-- 'pubcat' schema).
CREATE SCHEMA pubcat_shared;

-- ----------------------------------------------------------------------------
-- Views
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW pubcat_shared.public_publication_vw AS
select
  p.publication_guid,
  sc.title as series_category,
  s.title as series,
  --p.publication_key, 
  p.issue_identification,
	p.edition,
	p.originator,
	p.publication_year,                        
	p.title,
	p.geospatial_data_presentation_form,
	p.publication_place,
	p.publisher,
	p.other_citation_details,
	p.bcgs_link,
	p.pdf_link,
	p.zip_link,
  p.zip_content_link,
	p.other_link_1,
	p.other_link_2,
	p.other_link_3,
	p.thumbnail_link,
	p.online_linkage_8,
	p.online_linkage_9,
	p.online_linkage_10,
	p.online_linkage_11,
	p.larger_work_citation,
	p.citation_information,
	p.abstract,
	p.purpose,
	p.supplemental_information,
  p.date_range,
	p.beginning_date,
	p.ending_date,
	p.currentness_reference,
	p.progress,
	p.maintenance_and_update_frequency,
	p.bounding_coordinates,
	p.west_bounding_coordinate,
	p.east_bounding_coordinate,
	p.north_bounding_coordinate,
	p.south_bounding_coordinate,
	p.theme_keyword_thesaurus,
	p.theme_keyword_1,
	p.theme_keyword_2,
	p.theme_keyword_3,
	p.theme_keyword_4,
	p.theme_keyword_5,
	p.place_keyword_thesaurus,
	p.place_keyword_1,
	p.place_keyword_2,
	p.place_keyword_3,
	p.place_keyword_4,
	p.place_keyword_5,
	p.use_constraints,
	p.browse_graphic_file_type,
	p.geographic_coordinate_units,
	p.map_projection_name,
	p.grid_coordinate_system_name,
	p.utm_zone_number,
	p.ellipsoid_name,
	p.horizontal_datum,
	p.altitude_distance_units,
	p.distributor,
	p.distribution_liability,
	p.non_digital_form,
	p.scale,
	p.nts_maps,
	p.cost,
	p.stock_no,
  p.area,
  p.geometry
from pubcat.publication p
left join series s on p.series_guid = s.series_guid
left join series_category sc on s.series_category_guid = sc.series_category_guid
where p.is_public = true;

comment on view pubcat_shared.public_publication_vw is 'A view containing publication metadata that is suitable for public consumption';
comment on column pubcat_shared.public_publication_vw.publication_guid is 'The primary key uuid';
comment on column pubcat_shared.public_publication_vw.series_category is 'The title of the BCGS ''series category'' that the publication belongs to (e.g. ''Information Circular'' or ''GeoFile'')';
comment on column pubcat_shared.public_publication_vw.series is 'The title of the BCGS ''series'' that the publication belongs to';
comment on column pubcat_shared.public_publication_vw.issue_identification is 'A code that uniquely identifies the publication in a format used internally by BCGS (e.g. ''IC2025-01-01'' or ''P2025-01'')';
comment on column pubcat_shared.public_publication_vw.edition is 'A title for the larger work that this publication is part of';
comment on column pubcat_shared.public_publication_vw.originator is 'The author or a list of authors.  In most cases the value is a comma-separated list of people (e.g. ''Wilson, T.K., Bustin, R.M.'').  Can also be the name of an organization, such as Geoscience BC.';
comment on column pubcat_shared.public_publication_vw.publication_year is 'The year of publication.  In most cases this is just a 4-digit year, but in a small proportion of the records the value is a range (e.g. ''1975-1980'')';
comment on column pubcat_shared.public_publication_vw.title is 'The title of the publication';
comment on column pubcat_shared.public_publication_vw.geospatial_data_presentation_form is 'A succinct description of the types or formats of the digital files that represent or are associated with the publication (e.g. ''digital pdf file'', or ''PDF, ZIP, GDB, GRD, GEOTIFF'')';
comment on column pubcat_shared.public_publication_vw.publication_place is 'The place that the material was published.  For BCGS publications the place is usually ''Vancouver, British Columbia''.';
comment on column pubcat_shared.public_publication_vw.publisher is 'The name of the publisher.  For most BCGS publications the publisher is listed as ''Province of British Columbia''.';
comment on column pubcat_shared.public_publication_vw.other_citation_details is 'Miscellaneous other information about the publication.';
comment on column pubcat_shared.public_publication_vw.bcgs_link is 'The public URL of a BCGS web site which provides more information about the publication';
comment on column pubcat_shared.public_publication_vw.pdf_link is 'The public URL to download the principal PDF representing the publication';
comment on column pubcat_shared.public_publication_vw.zip_link is 'The public URL to download a .zip archive containing supplementary files related to the publication';
comment on column pubcat_shared.public_publication_vw.zip_content_link is 'Not used.';
comment on column pubcat_shared.public_publication_vw.other_link_1 is 'A public URL to a web site related to the publication';
comment on column pubcat_shared.public_publication_vw.other_link_2 is 'A public URL to a web site related to the publication';
comment on column pubcat_shared.public_publication_vw.other_link_3 is 'A public URL to a web site related to the publication';
comment on column pubcat_shared.public_publication_vw.thumbnail_link is 'A public URL to a thumbnail image representing the publication';
comment on column pubcat_shared.public_publication_vw.online_linkage_8 is 'A public URL to a related web page or a download associated with the publication';
comment on column pubcat_shared.public_publication_vw.online_linkage_9 is 'A public URL to a related web page or a download associated with the publication';
comment on column pubcat_shared.public_publication_vw.online_linkage_10 is 'A public URL to a related web page or a download associated with the publication';
comment on column pubcat_shared.public_publication_vw.online_linkage_11 is 'A public URL to a related web page or a download associated with the publication';
comment on column pubcat_shared.public_publication_vw.larger_work_citation is 'The larger work that this publication is part of';
comment on column pubcat_shared.public_publication_vw.citation_information is 'Identifies the specific section within a larger work where this publication can be found';
comment on column pubcat_shared.public_publication_vw.abstract is 'A paragraph-length summary of the publication''s contents or findings';
comment on column pubcat_shared.public_publication_vw.purpose is 'A description of the purpose of the work that was carried out and which resulted in this publication';
comment on column pubcat_shared.public_publication_vw.supplemental_information is 'A catch-all field with miscellaneous additional information about a publication that does not neatly fit into other columns';
comment on column pubcat_shared.public_publication_vw.date_range is 'The date range in which the study described by the publication was carried out (e.g. ''2013-2014'')';
comment on column pubcat_shared.public_publication_vw.beginning_date is 'The first year of the study which the publication describes';
comment on column pubcat_shared.public_publication_vw.ending_date is 'The last year of the study which the publication describes';
comment on column pubcat_shared.public_publication_vw.currentness_reference is 'A statement indicating if and when the publication has been updated since its original publication';
comment on column pubcat_shared.public_publication_vw.progress is 'A statement about the state of the project that this publication describes (e.g. ''complete'')';
comment on column pubcat_shared.public_publication_vw.maintenance_and_update_frequency is 'A statement indicating if, and possibly how often, updates to the publication are planned (e.g. ''on-going'', ''periodic'', ''complete'', or ''non-planned'')';
comment on column pubcat_shared.public_publication_vw.bounding_coordinates is 'Not used';
comment on column pubcat_shared.public_publication_vw.west_bounding_coordinate is 'The WGS84 longitude of the western edge of the bounding box representing the study area';
comment on column pubcat_shared.public_publication_vw.east_bounding_coordinate is 'TThe WGS84 longitude of the eastern edge of the bounding box representing the study area';
comment on column pubcat_shared.public_publication_vw.north_bounding_coordinate is 'The WGS84 longitude of the northern edge of the bounding box representing the study area';
comment on column pubcat_shared.public_publication_vw.south_bounding_coordinate is 'The WGS84 longitude of the southern edge of the bounding box representing the study area';
comment on column pubcat_shared.public_publication_vw.theme_keyword_thesaurus is 'Not used';
comment on column pubcat_shared.public_publication_vw.theme_keyword_1 is 'A keyword or tag that relates to the publication (but not to its corresponding location)';
comment on column pubcat_shared.public_publication_vw.theme_keyword_2 is 'A keyword or tag that relates to the publication (but not to its corresponding location)';
comment on column pubcat_shared.public_publication_vw.theme_keyword_3 is 'A keyword or tag that relates to the publication (but not to its corresponding location)';
comment on column pubcat_shared.public_publication_vw.theme_keyword_4 is 'A keyword or tag that relates to the publication (but not to its corresponding location)';
comment on column pubcat_shared.public_publication_vw.theme_keyword_5 is 'A keyword or tag that relates to the publication (but not to its corresponding location)';
comment on column pubcat_shared.public_publication_vw.place_keyword_thesaurus is 'Not used';
comment on column pubcat_shared.public_publication_vw.place_keyword_1 is 'A keyword or tag that relates to the location that the publication describes';
comment on column pubcat_shared.public_publication_vw.place_keyword_2 is 'A keyword or tag that relates to the location that the publication describes';
comment on column pubcat_shared.public_publication_vw.place_keyword_3 is 'A keyword or tag that relates to the location that the publication describes';
comment on column pubcat_shared.public_publication_vw.place_keyword_4 is 'A keyword or tag that relates to the location that the publication describes';
comment on column pubcat_shared.public_publication_vw.place_keyword_5 is 'A keyword or tag that relates to the location that the publication describes';
comment on column pubcat_shared.public_publication_vw.use_constraints is 'Not used';
comment on column pubcat_shared.public_publication_vw.browse_graphic_file_type is 'A list of file types of downloads related to this publication (e.g. ''PDF, ZIP (shp, pdf, xls, rtf)'')';
comment on column pubcat_shared.public_publication_vw.geographic_coordinate_units is 'If the publication is or includes a map, indicates the horizontal unit of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.map_projection_name is 'If the publication is or includes a map, indicates the name of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.grid_coordinate_system_name is 'If the publication is or includes a map, indicates the coordinate system name of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.utm_zone_number is 'If the publication is or includes a map, and the map is in a UTM project, identifies the UTM zone number.';
comment on column pubcat_shared.public_publication_vw.ellipsoid_name is 'If the publication is or includes a map, indicates the ellipsoid of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.horizontal_datum is 'If the publication is or includes a map, indicates the horizontal datum of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.altitude_distance_units is 'If the publication is or includes a map, indicates the unit of the altitude dimension of the map''s projection.';
comment on column pubcat_shared.public_publication_vw.distributor is 'The name of the distributor.  For internal BCGS publications this is often ''BC Geological Survey''';
comment on column pubcat_shared.public_publication_vw.distribution_liability is 'The meaning of this column is unknown';
comment on column pubcat_shared.public_publication_vw.non_digital_form is 'If there is a non-digital form of the publication, it is indicated with a statement in this column. (e.g. ''paper'' indicates that there is a print version)';
comment on column pubcat_shared.public_publication_vw.scale is 'The scale of mapping.  A value of 0 means validation is required.';
comment on column pubcat_shared.public_publication_vw.nts_maps is 'A list of NTS mapsheets. The list separator is inconsistent, and may be a comma, semi-color, or other character.  Different scales of mapsheets may be listed. (e.g. 093I,O,P; 094A,B'' or ''092J/03E'')';
comment on column pubcat_shared.public_publication_vw.cost is 'If the publication is not free, its cost may be listed here';
comment on column pubcat_shared.public_publication_vw.stock_no is 'The meaning of this column is unknown';
comment on column pubcat_shared.public_publication_vw.area is 'The size of the study area.  Units unknown';
comment on column pubcat_shared.public_publication_vw.geometry is 'A geospatial footprint representing the study area described in the publication';

-- ----------------------------------------------------------------------------
-- Roles
-- ----------------------------------------------------------------------------

-- This role should be assigned to any user that needs access to "data products"
-- in the pubcat_shared schema, including human users, or proxy users used 
-- on behalf of applications, database-to-database replication, etc.
CREATE ROLE pubcat_shared_reader NOLOGIN;

-- ----------------------------------------------------------------------------
-- Grants
-- ----------------------------------------------------------------------------

-- Grants affecting pubcat_clerk
GRANT SELECT, INSERT, UPDATE, DELETE ON pubcat.series_category TO pubcat_clerk;
GRANT SELECT, INSERT, UPDATE, DELETE ON pubcat.series TO pubcat_clerk;
GRANT pubcat_shared_reader TO pubcat_clerk;

-- Grants to pubcat_shared_reader
GRANT USAGE ON SCHEMA pubcat_shared TO pubcat_shared_reader;
GRANT SELECT ON pubcat_shared.public_publication_vw TO pubcat_shared_reader;

-- ----------------------------------------------------------------------------
-- Data
-- ----------------------------------------------------------------------------

INSERT INTO pubcat.series_category
(
    title,
    is_avail_as_public_search_filter
)
VALUES
    ('Annual Reports', true),
    ('Bulletins', true),
    ('Coal Reports', true),
    ('Digital Geoscience Data', true),
    ('Exploration & Geology', true),
    ('External Articles', true),
    ('GeoFiles', false),
    ('Geoscience BC Reports & Maps', true),
    ('Geoscience Maps', true),
    ('Geological Survey of Canada', false),
    ('Guidelines', true),
    ('Information Circulars', true),
    ('Internet Publications', true),
    ('MapPlace', true),
    ('Mineral Potential Maps', true),
    ('MINFILE', true),
    ('Mining & Mineral Statistics', true),
    ('Miscellaneous Maps & Reports', true),
    ('Oil & Gas Maps & Reports', true),
    ('Open Files', true),
    ('Papers', true),
    ('Petroleum Maps & Reports', true),
    ('Preliminary Map', true),
    ('Property File', true),
    ('Regional Geochemical Survey', true);

INSERT INTO pubcat.series (
    title
)
SELECT DISTINCT
    series_name
FROM pubcat.publication
WHERE series_name IS NOT NULL
  AND trim(series_name) <> '';

-- Assign series to series_category
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Annual Reports'
    AND s.title IN (
        'Annual Reports'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Bulletins'
    AND s.title IN (
        'Bulletin'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Coal Reports'
    AND s.title IN (
        'Coal Reports'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Digital Geoscience Data'
    AND s.title IN (
        'Digital Geoscience Data'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Exploration & Geology'
    AND s.title IN (
        'Exploration and Mining in BC', 
        'Exploration and Mining in BC - Regional Geologist Summaries',
        'Exploration in B.C.',
        'Geology in B.C.'
        'Geology, Exploration and Mining in B.C.',
        'Lode Metals',
        'Mineral Exploration Review'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'External Articles'
    AND s.title IN (
        'External Article'
    );    
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'GeoFiles'
    AND s.title IN (
        'GeoFile'
    );    
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Geoscience BC Reports & Maps'
    AND s.title IN (
        'Geoscience BC Major Projects',
        'Geoscience BC Map',
        'Geoscience BC Publications',
        'Geoscience BC Report',
        'Geoscience BC'
    );   
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Geoscience Maps'
    AND s.title IN (
        'Geoscience Map'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Geological Survey of Canada'
    AND s.title IN (
        'Canadian Geoscience Map',
        'Geological Survey of Canada Open File', 
        'Geological Survey of Canada Map'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Guidelines'
    AND s.title IN (
        'Guidelines'
    );      
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Information Circulars'
    AND s.title IN (
        'Information Circular'
    );                             
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Internet Publications'
    AND s.title IN (
        'Internet Publication'
    );       
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'MapPlace'
    AND s.title IN (
        'MapPlace'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Mineral Potential Maps'
    AND s.title IN (
        'Mineral Deposit Landuse Map', 
        'Mineral Potential Map'
    );                                        
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'MINFILE'
    AND s.title IN (
        'MINFILE'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Mining & Mineral Statistics'
    AND s.title IN (
        'BC Mineral Statistics',
        'Mining in B.C.'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Miscellaneous Maps & Reports'
    AND s.title IN (
        'Mineral Development Agreement',
        'Miscellaneous Map',
        'Miscellaneous Publication',
        'Miscellaneous Reports',
        'Regulations',
        'Special Reports'
    ); 
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Oil & Gas Maps & Reports'
    AND s.title IN (
        'Energy Data Centre Reports', 
        'Energy Open File', 
        'Internet Publication',
        'Oil and Gas Activity Reports', 
        'Oil and Gas Geoscience Reports', 
        'Oil and Gas Maps and Misc.', 
        'Oil and Gas Reports',
        'Summary of Activities'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Open Files'
    AND s.title IN (
        'Open File'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Papers'
    AND s.title IN (
        'Paper'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Petroleum Maps & Reports'
    AND s.title IN (
        'Petroleum Geology Map',
        'Petroleum Geology Open File',
        'Petroleum Geology Paper',
        'Petroleum Geology Poster',
        'Petroleum Special Paper', 
        'Petroleum Technical Paper', 
        'PNG Reports'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Preliminary Map'
    AND s.title IN (
        'Preliminary Map'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Property File'
    AND s.title IN (
        'Property File'
    );
UPDATE pubcat.series s
  SET series_category_guid = sc.series_category_guid
  FROM pubcat.series_category sc
  WHERE sc.title = 'Regional Geochemical Survey'
    AND s.title IN (
        'Regional Geochemical Survey'
    );                          

UPDATE pubcat.publication p
  SET series_guid = s.series_guid
  FROM pubcat.series s
  WHERE TRIM(p.series_name) = TRIM(s.title)
    AND p.series_name IS NOT NULL
    AND p.series_guid IS NULL;

-- ----------------------------------------------------------------------------
-- Drops
-- ----------------------------------------------------------------------------

ALTER TABLE pubcat.publication DROP COLUMN series_name;
ALTER TABLE pubcat.publication_history DROP COLUMN series_name;