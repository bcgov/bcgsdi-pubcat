import { afterEach, describe, expect, it, vi } from 'vitest';

import { prisma } from '../core/prisma.js';
import { PublicationService, PublicationServicePrivate } from './publication-service.js';

describe('PublicationService public visibility', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('searchPublications', () => {
    it('only queries public publications when no filter is provided', async () => {
      const findManySpy = vi.spyOn(prisma.publication, 'findMany').mockResolvedValue([] as any);

      const countSpy = vi.spyOn(prisma.publication, 'count').mockResolvedValue(0);

      await PublicationService.searchPublications();

      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([{ is_public: true }]),
          }),
        }),
      );

      expect(countSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([{ is_public: true }]),
          }),
        }),
      );
    });

    it('only queries public publications when a search filter is provided', async () => {
      const filter = {
        field: 'title' as const,
        operator: 'contains' as const,
        value: 'Geology',
      };

      const findManySpy = vi.spyOn(prisma.publication, 'findMany').mockResolvedValue([] as any);

      vi.spyOn(prisma.publication, 'count').mockResolvedValue(0);

      await PublicationService.searchPublications(filter);

      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([{ is_public: true }]),
          }),
        }),
      );
    });
  });

  describe('getPublication', () => {
    it('only retrieves public publications', async () => {
      const publicationGuid = '123e4567-e89b-12d3-a456-426614174000';

      const findUniqueSpy = vi.spyOn(prisma.publication, 'findUnique').mockResolvedValue(null);

      const result = await PublicationService.getPublication(publicationGuid);

      expect(result).toBeNull();

      expect(findUniqueSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            publication_guid: publicationGuid,
            is_public: true,
          },
        }),
      );
    });
  });

  describe('searchPublicationsRaw', () => {
    it('only queries public publications when no filter is provided', async () => {
      const findManySpy = vi.spyOn(prisma.publication, 'findMany').mockResolvedValue([] as any);

      await PublicationServicePrivate.searchPublicationsRaw();

      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([{ is_public: true }]),
          }),
        }),
      );
    });
  });

  describe('exportPublicationsToExcel', () => {
    it('uses the public-only publication query', async () => {
      const searchSpy = vi
        .spyOn(PublicationServicePrivate, 'searchPublicationsRaw')
        .mockResolvedValue([]);

      const stream = PublicationService.exportPublicationsToExcel();

      // Consume the stream so the asynchronous workbook generation completes.
      for await (const _chunk of stream) {
        // No content assertions needed here.
        void _chunk;
      }

      expect(searchSpy).toHaveBeenCalledWith([], { field: 'title', direction: 'asc' }, 0, 500);
    });
  });
});
