# Contributing

Bug reports, ideas, translations and pull requests are welcome.

## Reporting a bug

Open an [issue](https://github.com/Joeyschrama/leapmotor-mate-card/issues/new/choose) and fill in the
form. The card version, your Home Assistant version and a screenshot help the most. Remove your
car's VIN and location from anything you post.

## Working on the code

```sh
npm ci
npm test              # unit tests
npm run lint          # eslint and prettier
npm run build         # builds dist/leapmotor-mate-card.js
npm run preview:dev   # preview page with a fake car
```

- Keep changes small and add a test for new logic.
- Text shown to users lives in `src/i18n/*.json`; add a key to every language file.
- Add a line to `CHANGELOG.md` for anything users will notice.

## Translations

Copy `src/i18n/en.json`, translate the values and open a pull request. Machine-translated text is
fine as a start; say so in the pull request and a native speaker can polish it.
