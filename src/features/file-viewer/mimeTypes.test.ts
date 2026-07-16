import { describe, expect, it } from 'vitest';

import {
  doesDocumentPreviewApiSupportFile,
  getComputedMimeType,
  getViewerType,
  inferMimeTypeFromUrl,
  isNativelySupportedMimeType,
} from './mimeTypes';

describe('mimeTypes', () => {
  describe('isNativelySupportedMimeType', () => {
    it('accepts native image/pdf/text types', () => {
      expect(isNativelySupportedMimeType('application/pdf')).toBe(true);
      expect(isNativelySupportedMimeType('image/png')).toBe(true);
      expect(isNativelySupportedMimeType('text/plain')).toBe(true);
    });

    it('rejects missing and unsupported types', () => {
      expect(isNativelySupportedMimeType(null)).toBe(false);
      expect(isNativelySupportedMimeType(undefined)).toBe(false);
      expect(isNativelySupportedMimeType('application/msword')).toBe(false);
    });
  });

  describe('doesDocumentPreviewApiSupportFile', () => {
    it('matches Office mime types', () => {
      expect(
        doesDocumentPreviewApiSupportFile({
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      ).toBe(true);
    });

    it('matches by filename extension', () => {
      expect(doesDocumentPreviewApiSupportFile({ name: 'spec.docx' })).toBe(true);
      expect(doesDocumentPreviewApiSupportFile({ name: 'sheet.xlsx?v=1' })).toBe(true);
    });

    it('returns false when neither mime nor extension match', () => {
      expect(doesDocumentPreviewApiSupportFile({ name: 'photo.raw', mimeType: 'image/x-raw' })).toBe(
        false
      );
    });
  });

  describe('inferMimeTypeFromUrl', () => {
    it('infers from path, query, and hash', () => {
      expect(inferMimeTypeFromUrl('https://cdn.example/a/b/file.PDF')).toBe('application/pdf');
      expect(inferMimeTypeFromUrl('/docs/plot.png?x=1#frag')).toBe('image/png');
      expect(inferMimeTypeFromUrl('notes.txt')).toBe('text/plain');
    });

    it('returns undefined for unknown or extension-less names', () => {
      expect(inferMimeTypeFromUrl('README')).toBeUndefined();
      expect(inferMimeTypeFromUrl('.gitignore')).toBeUndefined();
      expect(inferMimeTypeFromUrl('archive.zip')).toBeUndefined();
    });
  });

  describe('getComputedMimeType', () => {
    it('canonicalises aliases from mimeType', () => {
      expect(getComputedMimeType({ mimeType: 'image/jpg' })).toBe('image/jpeg');
      expect(getComputedMimeType({ mimeType: 'image/tif' })).toBe('image/tiff');
      expect(getComputedMimeType({ mimeType: 'image/svg' })).toBe('image/svg+xml');
      expect(getComputedMimeType({ mimeType: 'application/txt' })).toBe('text/plain');
    });

    it('falls back to name inference', () => {
      expect(getComputedMimeType({ name: 'chart.webp' })).toBe('image/webp');
    });

    it('returns undefined when nothing is available', () => {
      expect(getComputedMimeType({})).toBeUndefined();
    });
  });

  describe('getViewerType', () => {
    it('maps mime types to viewer kinds', () => {
      expect(getViewerType(undefined)).toBe('unsupported');
      expect(getViewerType('application/pdf')).toBe('pdf');
      expect(getViewerType('image/jpeg')).toBe('image');
      expect(getViewerType('text/csv')).toBe('text');
      expect(getViewerType('application/msword')).toBe('pdf');
      expect(getViewerType('application/octet-stream')).toBe('unsupported');
    });
  });
});
