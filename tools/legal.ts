// Writes PRIVACY.md and TERMS.md from the text the app shows, so the two cannot drift.
// Run from the project root: npx tsx tools/legal.ts
import { writeFileSync } from 'node:fs';
import { PRIVACY, TERMS, type LegalEntry } from '../src/client/legal';

const page = (title: string, intro: string, entries: LegalEntry[]): string =>
  `# ${title}\n\n${intro}\n\n${entries.map(entry => `## ${entry.title}\n\n${entry.text}`).join('\n\n')}\n`;

writeFileSync('PRIVACY.md', page('Final Circle: privacy policy', 'This is the same text the game shows under "How it works", then "Privacy".', PRIVACY));
writeFileSync('TERMS.md', page('Final Circle: terms', 'This is the same text the game shows under "How it works", then "Terms".', TERMS));
console.log('wrote PRIVACY.md and TERMS.md');
