/**
 * The game's own privacy policy and terms, as Reddit's rules for apps require. They are shown in the
 * app and mirrored in PRIVACY.md and TERMS.md; a test keeps the two the same. Every sentence here
 * must describe what the code does: change the code and this text together.
 */

export interface LegalEntry {
  title: string;
  text: string;
}

export const PRIVACY: LegalEntry[] = [
  {
    title: 'What the game stores',
    text: 'When you play, Final Circle stores your Reddit username and user ID, the squares you chose, your result, and your streak and win counts. If you post your result as a comment, it also stores where that comment is.',
  },
  {
    title: 'Where it is kept',
    text: 'In Reddit\'s own storage for apps, separately for each subreddit the game is installed in. The game sends nothing to any other service.',
  },
  {
    title: 'Who can see it',
    text: 'Your username and result appear on the island\'s leaderboard. Your run appears, under your username, as an opponent in other players\' runs, and its route is shown to a player whose match you won. A day\'s winner is named on the next island and given a flair in the subreddit.',
  },
  {
    title: 'How long it is kept',
    text: 'Everything about a run is deleted automatically within 30 days of the last run on that island. Your streak and win counts are deleted 30 days after your last run. If you delete your Reddit account, what the game stored about you is gone within those 30 days.',
  },
  {
    title: 'Comments',
    text: 'The game posts a comment for you only when you press the button. It is an ordinary Reddit comment that you can delete on Reddit. When you do, the game forgets it.',
  },
  {
    title: 'Questions',
    text: 'Message the moderators of the subreddit you are playing in.',
  },
];

export const TERMS: LegalEntry[] = [
  {
    title: 'The game',
    text: 'Final Circle is a free game played inside Reddit, made by an independent developer. It is not run by Reddit. Reddit\'s own User Agreement and rules apply to everything you do on Reddit, including here.',
  },
  {
    title: 'Playing fair',
    text: 'You get one official run per island. Do not use scripts or more than one account to change results.',
  },
  {
    title: 'Your comments',
    text: 'A result comment is posted only when you ask for it, and you are responsible for it like any other comment you make.',
  },
  {
    title: 'No guarantees',
    text: 'The game is provided as it is, without any guarantee that it will always be available or free of errors. Places, streaks and flair have no monetary value.',
  },
  {
    title: 'Changes',
    text: 'These terms and the privacy policy may change. The current versions are always in the game.',
  },
];

/** Where a player reports a problem: a message to the moderators of the subreddit they are playing in. */
export function reportUrl(subredditName: string): string {
  return `https://www.reddit.com/message/compose?to=/r/${subredditName}`;
}
