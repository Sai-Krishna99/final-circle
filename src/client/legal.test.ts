import { describe, expect, it } from 'vitest';
import privacyFile from '../../PRIVACY.md?raw';
import termsFile from '../../TERMS.md?raw';
import { PRIVACY, TERMS, reportUrl } from './legal';

const all = (entries: { text: string }[]): string => entries.map(entry => entry.text).join(' ');

describe('the privacy policy', () => {
  it('says what is stored, where, and for how long', () => {
    const text = all(PRIVACY);
    for (const stored of ['username', 'user ID', 'squares you chose', 'result', 'streak']) expect(text).toContain(stored);
    expect(text).toContain('30 days');
    expect(text).toContain('sends nothing to any other service');
    expect(text).toContain('delete your Reddit account');
  });

  it('is the same in the app and in PRIVACY.md', () => {
    const published = privacyFile;
    for (const entry of PRIVACY) {
      expect(published).toContain(`## ${entry.title}`);
      expect(published).toContain(entry.text);
    }
  });
});

describe('the terms', () => {
  it('say the game is not Reddit\'s and promise nothing it cannot keep', () => {
    const text = all(TERMS);
    expect(text).toContain('not run by Reddit');
    expect(text).toContain('User Agreement');
    expect(text).toContain('without any guarantee');
  });

  it('are the same in the app and in TERMS.md', () => {
    const published = termsFile;
    for (const entry of TERMS) {
      expect(published).toContain(`## ${entry.title}`);
      expect(published).toContain(entry.text);
    }
  });
});

describe('reportUrl', () => {
  it('opens a message to the subreddit\'s moderators', () => {
    expect(reportUrl('final_circle_dev')).toBe('https://www.reddit.com/message/compose?to=/r/final_circle_dev');
  });
});
