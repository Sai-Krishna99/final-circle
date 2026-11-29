declare module '*.png' {
  const content: string;
  export default content;
}

declare module '*.jpg' {
  const content: string;
  export default content;
}

/** A file's text, bundled as a string. Used by tests that compare a document with what the app shows. */
declare module '*?raw' {
  const text: string;
  export default text;
}
