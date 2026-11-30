import { describe, expect, it } from 'vitest';
import privacyFile from '../../PRIVACY.md?raw';
import termsFile from '../../TERMS.md?raw';
import { PRIVACY, TERMS, reportUrl } from './legal';

const all = (entries: { text: string }[]): string => entries.map(entry => entry.text).join(' ');

describe('the privacy policy', () => {
  it('says what is stored, where, and for how long', () => {
    const text = all(PRIVACY);
    for (const stored of ['username', 'user ID', 'squares you chose', 'when you started and finished', 'result', 'streak, run and win counts', 'comment\'s ID and address', 'in your browser only']) expect(text).toContain(stored);
    expect(text).toContain('Only to run the game');
    expect(text).toContain('no later than 30 days after you play');
    expect(text).toContain('stay there under Reddit\'s rules');
    expect(text).toContain('If it was posted from your account');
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
    expect(text).toContain('one official run per island while its results are kept');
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
