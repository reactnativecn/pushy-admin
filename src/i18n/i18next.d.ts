import 'i18next';

declare module 'i18next' {
  interface CustomTypeOptions {
    // Matches the runtime option in ./index.ts.
    returnEmptyString: true;
    // Keys are plain strings here, so the check cannot verify any variable and
    // only rejects helpers that take `t` as `(key, options?) => string`.
    strictInterpolationChecks: false;
  }
}
