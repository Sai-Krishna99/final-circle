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
    text: 'When you play, Final Circle stores your Reddit username and user ID, the squares you chose, when you started and finished, your result, and your streak, run and win counts. If you post your result as a comment, it also stores that comment\'s ID and address. Your sound setting is kept in your browser only.',
  },
  {
    title: 'Why',
    text: 'Only to run the game: to resume your run, rank the leaderboard, put your run in other players\' lobbies and count your streak.',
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
    text: 'Everything the game stores about your runs on an island, including your place on its leaderboard and the record of a result comment, is deleted automatically no later than 30 days after you play. Your streak and counts are deleted 30 days after your last finished official run. If you delete your Reddit account, everything the game stored about you is gone within 30 days. A winner\'s flair and any result comment are on Reddit, not in the game, and stay there under Reddit\'s rules.',
  },
  {
    title: 'Comments',
    text: 'The game posts a comment for you only when you press the button. It is an ordinary Reddit comment. If it was posted from your account you can delete it on Reddit, and the game then forgets it.',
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
    text: 'You get one official run per island while its results are kept. Do not use scripts or more than one account to change results.',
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
