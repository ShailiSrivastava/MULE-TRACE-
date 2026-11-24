import { describe, expect, it } from 'vitest';
import { isUuid } from './identifiers';

describe('resource identifier validation', () => {
  it('accepts UUIDs and surrounding whitespace', () => {
    expect(isUuid('  b005b24e-b686-4ec1-bf4d-388892026a88  ')).toBe(true);
  });

  it('rejects incomplete and non-UUID input', () => {
    expect(isUuid('investigator-id')).toBe(false);
    expect(isUuid('b005b24e-b686-4ec1-bf4d')).toBe(false);
  });
});
