import { describe, expect, it } from 'vitest';

import { buildSessionOgImageUrl } from './og-url';

describe('buildSessionOgImageUrl', () => {
  it('falls back to default og-image.png when session or id is missing', () => {
    expect(buildSessionOgImageUrl('https://d2onetrick.com', undefined)).toBe(
      'https://d2onetrick.com/og-image.png',
    );
    expect(buildSessionOgImageUrl('https://d2onetrick.com', {})).toBe(
      'https://d2onetrick.com/og-image.png',
    );
  });

  it('includes session status and match count in the version query parameter', () => {
    expect(
      buildSessionOgImageUrl('https://d2onetrick.com', {
        id: 'PLsQt2GJPVPBoHgUfPk7',
        status: 'pending',
        aggregateIds: ['a', 'b', 'c'],
      }),
    ).toBe(
      'https://d2onetrick.com/og/session/PLsQt2GJPVPBoHgUfPk7.png?v=pending-3',
    );

    expect(
      buildSessionOgImageUrl(
        'https://d2onetrick.com',
        {
          id: 'PLsQt2GJPVPBoHgUfPk7',
          status: 'completed',
          aggregateIds: ['a', 'b'],
        },
        28,
      ),
    ).toBe(
      'https://d2onetrick.com/og/session/PLsQt2GJPVPBoHgUfPk7.png?v=completed-28',
    );
  });

  it('defaults status and count safely when omitted', () => {
    expect(
      buildSessionOgImageUrl('https://d2onetrick.com', {
        id: 'sess-1',
      }),
    ).toBe('https://d2onetrick.com/og/session/sess-1.png?v=unknown-0');
  });
});
