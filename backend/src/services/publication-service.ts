import { prisma } from '../core/prisma.js';

import ExcelJS from 'exceljs';
import { Geometry } from 'geojson';
import { PassThrough, type Readable } from 'node:stream';
import { PublicationAdapter } from '../adapters/publication-adapter.js';
import { config } from '../core/config.js';
import { Prisma } from '../generated/prisma/client.js';
import { UserInputError } from '../types/error.js';
import {
  ApiPublication,
  PublicationFilter,
  PublicationFilterableField,
  PublicationFilterClause,
  PublicationSort,
  PublicationSortField,
  publicationSortFieldSchema,
} from '../types/publication.js';
import { SearchResponse } from '../types/search.js';
import { SearchHelperService } from './search-helper-service.js';

type TransactionClient = any;

export const SEARCH_FIELD_TYPES = {
  scale: 'number',
};

// Export column definition
type ExportColumn<T> = {
  header: string;
  value: (record: T) => ExcelJS.CellValue;
};

const includeSeries = {
  series: {
    select: {
      series_guid: true,
      title: true,
      series_category: {
        select: {
          series_category_guid: true,
          title: true,
        },
      },
    },
  },
};

type PublicationWithJoins = Prisma.publicationGetPayload<{
  include: typeof includeSeries;
}>;

export const PublicationServicePrivate = {
  /* 
  Similar to searchPublications, but...
  returns a raw list of prisma publication objects rather than SearchResponse<ApiPublication>
  */
  async searchPublicationsRaw(
    filter: PublicationFilter | PublicationFilterClause[] = [],
    sort: PublicationSort = { field: 'title', direction: 'asc' },
    offset = 0,
    limit = 20,
  ): Promise<PublicationWithJoins[]> {
    const filterWhere = SearchHelperService.searchFilterToWhere(
      filter,
      (clause: PublicationFilterClause) => PublicationServicePrivate.filterClauseToWhere(clause),
    );

    const where = {
      AND: [{ is_public: true }, filterWhere],
    };

    const orderBy = PublicationServicePrivate.sortToOrderBy(sort);

    const publicationsQuery = {
      where,
      orderBy,
      skip: offset,
      take: limit,
      include: includeSeries,
    };

    const publications = await prisma.publication.findMany(publicationsQuery);

    return publications;
  },

  validateFieldSupportsOperators(field: PublicationFilterableField, operator: string) {
    //fields not listed here are assumed to support all operators
    const fieldOperatorMappings = {
      map_scale: ['eq'],
    } as any;
    if (Object.hasOwn(fieldOperatorMappings, field)) {
      if (fieldOperatorMappings[field].find((op: any) => op == operator) == undefined) {
        throw new UserInputError(`field '${field}' does not support operator '${operator}'`);
      }
    }
  },

  // Only include here columns in the primary query table (i.e. publication).
  // Exclude columns joined from other tables.
  searchFieldToDbCol(field: PublicationFilterableField): string | undefined {
    const oneToOneMappings = {
      publication_guid: 'publication_guid',
      publication_key: 'publication_key',
      title: 'title',
      abstract: 'abstract',
      publication_year: 'publication_year',
      author: 'originator',
      nts_map: 'nts_maps',
      map_scale: 'scale',
      issue_id: 'issue_identification',
      create_timestamp: 'create_timestamp',
      update_timestamp: 'update_timestamp',
    } as any;
    if (Object.hasOwn(oneToOneMappings, field)) {
      return oneToOneMappings[field];
    }
    return undefined;
  },

  // Only include here columns in the primary query table (i.e. publication).
  // Exclude columns joined from other tables.
  sortFieldToDbCol(field: PublicationSortField): string | undefined {
    const oneToOneMappings = {
      publication_guid: 'publication_guid',
      publication_key: 'publication_key',
      title: 'title',
      abstract: 'abstract',
      publication_year: 'publication_year',
      author: 'originator',
      issue_id: 'issue_identification',
      create_timestamp: 'create_timestamp',
      update_timestamp: 'update_timestamp',
    } as any;
    if (Object.hasOwn(oneToOneMappings, field)) {
      return oneToOneMappings[field];
    }
    return undefined;
  },

  /**
   * Converts a single {@link PublicationFilterClause} into a Prisma `where` fragment.
   */
  filterClauseToWhere(clause: PublicationFilterClause): Record<string, unknown> {
    const { field, operator, value } = clause;
    const numericColumns = ['scale', 'publication_key'];

    // Check if the given field supports the given operator.
    this.validateFieldSupportsOperators(field, operator);

    // Check the normal case: where the filter field maps
    // to a single database column *in the publication table*
    const dbCol = this.searchFieldToDbCol(field);
    if (dbCol) {
      // For filters applied to any db column that is numeric, coerce the values
      // into numbers
      const coerseValueTo = numericColumns.find((c) => c == dbCol) ? 'number' : undefined;

      return {
        [dbCol]: SearchHelperService.operatorToPrisma(operator, value, coerseValueTo),
      };
    }

    // Special cases below...

    if (field == 'series') {
      return {
        series: {
          is: {
            title: value,
          },
        },
      };
    }

    if (field == 'series_category') {
      return {
        series: {
          is: {
            series_category: {
              is: {
                title: value,
              },
            },
          },
        },
      };
    }

    if (field == 'any') {
      if (operator != 'contains') {
        throw "unsupported operator for 'any'";
      }

      const anyFilterNodes: PublicationFilterClause[] = [
        { field: 'title', operator: 'contains', value: value },
        { field: 'abstract', operator: 'contains', value: value },
        { field: 'nts_map', operator: 'contains', value: value },
        { field: 'publication_year', operator: 'contains', value: value },
        { field: 'author', operator: 'contains', value: value },
        { field: 'issue_id', operator: 'contains', value: value },
        { field: 'keyword', operator: 'contains', value: value },
      ];

      const anyWhereNodes = anyFilterNodes.map((n) => this.filterClauseToWhere(n));

      // Also search the series category title.
      anyWhereNodes.push({
        series: {
          is: {
            series_category: {
              is: {
                title: SearchHelperService.operatorToPrisma('contains', value),
              },
            },
          },
        },
      });

      if (!Number.isNaN(Number(value))) {
        anyWhereNodes.push({
          map_scale: SearchHelperService.operatorToPrisma('eq', value, 'number'),
        });

        anyWhereNodes.push({
          publication_key: SearchHelperService.operatorToPrisma('eq', value, 'number'),
        });
      }

      return {
        OR: anyWhereNodes,
      };
    }

    // If filtering by keyword, search against several different columns in the database
    if (field == 'keyword') {
      const keywordDbCols = [
        'theme_keyword_1',
        'theme_keyword_2',
        'theme_keyword_3',
        'theme_keyword_4',
        'theme_keyword_5',
        'place_keyword_1',
        'place_keyword_2',
        'place_keyword_3',
        'place_keyword_4',
        'place_keyword_5',
      ];
      return {
        OR: keywordDbCols.map((keywordDbCol) => {
          return {
            [keywordDbCol]: SearchHelperService.operatorToPrisma(operator, value),
          };
        }),
      };
    }

    throw new UserInputError(`Unsupported filter field: ${field}`);
  },

  sortToOrderBy(sort: PublicationSort): any {
    if (Array.isArray(sort)) {
      return sort.map((s) => this.sortToOrderBy(s));
    } else {
      const parsedSort = publicationSortFieldSchema.safeParse(sort.field);
      if (!parsedSort.success) {
        throw new UserInputError('Unsupported sort');
      }

      // Handle the standard case: where the sort field corresponds to a column in the
      // primary table queried (i.e. publication)
      const sortField = this.sortFieldToDbCol(sort.field);

      if (sortField) {
        return {
          [sortField]: sort.direction,
        };
      }

      // Special cases: where the sort field corresponds to columns in tables joined
      // to the primary table, but not in the primary table directly.

      if (sort.field == 'series') {
        return {
          series: {
            title: sort.direction,
          },
        };
      }
      if (sort.field == 'series_category') {
        return {
          series: {
            series_category: {
              title: sort.direction,
            },
          },
        };
      }

      return undefined;
    }
  },

  async getPublicationGeometry(
    publicationGuid: string,
    tx?: TransactionClient,
  ): Promise<Geometry | null> {
    const db = tx ?? prisma;

    // Read geometry using raw SQL because the PostGIS geometry type is not
    // natively supported by Prisma (it appears as Unsupported("geometry") in
    // the schema and is excluded from generated query results).
    // Note: a second round-trip is necessary here because replacing the Prisma
    // findUnique (and all its nested includes) with a single raw SQL query would
    // be significantly more complex. Prisma's tagged-template $queryRaw passes
    // all interpolated values as bound parameters, so this is not susceptible
    // to SQL injection.

    const geometryRows = await db.$queryRaw<[{ geometry_json: string | null }]>`
        SELECT ST_AsGeoJSON(geometry)::text AS geometry_json
        FROM ${Prisma.raw(`"${config.get('db:schema')}".publication`)}
        WHERE publication_guid = ${publicationGuid}::uuid
      `;

    // geometryRows may be empty if the row was deleted between the two queries
    // (a transient race condition). Treat missing geometry as null in that case.
    const geometryJson = geometryRows.length > 0 ? (geometryRows[0].geometry_json ?? null) : null;

    const geometry = geometryJson ? (JSON.parse(geometryJson) as Geometry) : null;
    return geometry;
  },
};

// ---------------------------------------------------------------------------
// Public interface
// ---------------------------------------------------------------------------

export const PublicationService = {
  async searchPublications(
    filter: PublicationFilter | PublicationFilterClause[] = [],
    sort: PublicationSort = { field: 'title', direction: 'asc' },
    offset = 0,
    limit = 20,
  ): Promise<SearchResponse<ApiPublication>> {
    const filterWhere = SearchHelperService.searchFilterToWhere(
      filter,
      (clause: PublicationFilterClause) => PublicationServicePrivate.filterClauseToWhere(clause),
    );

    const where = {
      AND: [{ is_public: true }, filterWhere],
    };

    const orderBy = PublicationServicePrivate.sortToOrderBy(sort);

    const countQuery = {
      where,
    };

    const publicationsQuery = {
      where,
      orderBy,
      skip: offset,
      take: limit,
      include: includeSeries,
    };

    const publications = await prisma.publication.findMany(publicationsQuery);
    const count = await prisma.publication.count(countQuery);

    return {
      items: publications.map(PublicationAdapter.toApi),
      total: count,
      offset: offset,
      limit: limit,
    };
  },

  async getPublication(
    publicationGuid: string,
    tx?: TransactionClient,
  ): Promise<ApiPublication | null> {
    // TODO: refactor this to the "doWork" format for dealing with cases with and without a given tx param.
    // The 'db' approach used here was only suitable when there was just a single database statement in this method, but
    // now we've added a call to getPublicationVersionGeometry(..., db)
    const db = tx ?? prisma;

    const publication = await db.publication.findUnique({
      where: {
        publication_guid: publicationGuid,
        is_public: true,
      },
      include: includeSeries,
    });

    const apiPublication: ApiPublication | null = publication
      ? PublicationAdapter.toApi(publication)
      : null;

    //inject the geometry into the current_publication_version
    if (apiPublication) {
      apiPublication.geometry = await PublicationServicePrivate.getPublicationGeometry(
        publicationGuid,
        db,
      );
    }

    return apiPublication;
  },

  exportPublicationsToExcel(
    filter: PublicationFilter | PublicationFilterClause[] = [],
    sort: PublicationSort = { field: 'title', direction: 'asc' },
  ): Readable {
    const BATCH_SIZE = 500;

    const publicationColumns = [
      { header: 'Publication GUID', value: (p) => p.publication_guid },
      { header: 'Series', value: (p) => p?.series?.title ?? '' },
      { header: 'Series category', value: (p) => p?.series?.series_category?.title ?? '' },
      { header: 'Issue', value: (p) => p.issue_identification },
      { header: 'Title', value: (p) => p.title },
      { header: 'Author', value: (p) => p.originator },
      { header: 'Publication year', value: (p) => p.publication_year },
      { header: 'Abstract', value: (p) => p.abstract },
      { header: 'Other', value: (p) => p.other_citation_details },
      { header: 'Web link', value: (p) => p.bcgs_link },
      { header: 'PDF link', value: (p) => p.pdf_link },
      { header: 'Zip link', value: (p) => p.zip_link },
      { header: 'Zip content link', value: (p) => p.zip_content_link },
      { header: 'Other link 1', value: (p) => p.other_link_1 },
      { header: 'Other link 2', value: (p) => p.other_link_2 },
      { header: 'Other link 3', value: (p) => p.other_link_3 },
      { header: 'Thumbnail link', value: (p) => p.thumbnail_link },
      { header: 'Larger work citation', value: (p) => p.larger_work_citation },
      { header: 'Purpose', value: (p) => p.purpose },
      { header: 'Scale', value: (p) => p.scale },
      { header: 'West bounding coordinate', value: (p) => p.west_bounding_coordinate },
      { header: 'East bounding coordinate', value: (p) => p.east_bounding_coordinate },
      { header: 'North bounding coordinate', value: (p) => p.north_bounding_coordinate },
      { header: 'South bounding coordinate', value: (p) => p.south_bounding_coordinate },
      { header: 'Theme keyword 1', value: (p) => p.theme_keyword_1 },
      { header: 'Theme keyword 2', value: (p) => p.theme_keyword_2 },
      { header: 'Theme keyword 3', value: (p) => p.theme_keyword_3 },
      { header: 'Theme keyword 4', value: (p) => p.theme_keyword_4 },
      { header: 'Theme keyword 5', value: (p) => p.theme_keyword_5 },
      { header: 'Place keyword 1', value: (p) => p.place_keyword_1 },
      { header: 'Place keyword 2', value: (p) => p.place_keyword_2 },
      { header: 'Place keyword 3', value: (p) => p.place_keyword_3 },
      { header: 'Place keyword 4', value: (p) => p.place_keyword_4 },
      { header: 'Place keyword 5', value: (p) => p.place_keyword_5 },
      { header: 'Browse Graphic File Type', value: (p) => p.browse_graphic_file_type },
      { header: 'NTS Maps', value: (p) => p.nts_maps },
    ] satisfies ExportColumn<PublicationWithJoins>[];

    const output = new PassThrough();

    void (async () => {
      const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
        stream: output,
        useStyles: false,
        useSharedStrings: false,
      });

      const worksheet = workbook.addWorksheet('Publications');

      worksheet.addRow(publicationColumns.map(({ header }) => header)).commit();

      let offset = 0;

      while (true) {
        const publications = await PublicationServicePrivate.searchPublicationsRaw(
          filter,
          sort,
          offset,
          BATCH_SIZE,
        );

        for (const publication of publications) {
          worksheet.addRow(publicationColumns.map(({ value }) => value(publication))).commit();
        }

        offset += publications.length;

        if (publications.length < BATCH_SIZE) {
          break;
        }
      }

      worksheet.commit();
      await workbook.commit();
    })().catch((error: unknown) => {
      output.destroy(error instanceof Error ? error : new Error(String(error)));
    });

    return output;
  },
};
