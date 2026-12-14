import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPreferences, setPreferences } from '~/.server/preferences';

import { saveFireteamMemberPreferences } from './fireteam-preferences';

vi.mock('~/.server/preferences', () => ({
  getPreferences: vi.fn(),
  setPreferences: vi.fn(),
}));

describe('saveFireteamMemberPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setPreferences).mockResolvedValue({
      headers: { 'Set-Cookie': 'prefs=updated' },
    });
  });

  it('merges new member character selections with existing saved preferences', async () => {
    vi.mocked(getPreferences).mockResolvedValueOnce({
      fireteam: { 'user-existing': 'char-existing' },
    });

    const request = new Request('http://localhost/action/start-session');
    const result = await saveFireteamMemberPreferences(request, [
      { userId: 'user-2', characterId: 'char-2-warlock' },
      { userId: '', characterId: 'ignored' },
    ]);

    expect(setPreferences).toHaveBeenCalledWith(request, {
      fireteam: {
        'user-existing': 'char-existing',
        'user-2': 'char-2-warlock',
      },
    });
    expect(result).toEqual({
      headers: { 'Set-Cookie': 'prefs=updated' },
    });
  });
});
