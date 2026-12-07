# Development workflow

Use this order for every change:

1. Change the code and update the related documentation.
2. Run formatting and lint checks. Fix any problems before running tests.
3. Run the tests that cover the change.
4. Review the diff and commit the change after all required checks pass.

Keep commits small and focused on one feature, behavior, or cleanup. Include
the related code, tests, and documentation in the same commit. Split unrelated
work into separate commits. Do not put all pending changes into one commit.

Write commit messages, code comments, and documentation in simple English.
Use clear names and a code structure that is easy to follow. Explain what
changes, why it changes, and how to check it. Keep translated user interface
messages in their existing languages.

## Checks

- Run `npm run format:check` and `npm run lint` before JavaScript tests.
- Run the PHP code style check before PHP tests:
  `php vendor/squizlabs/php_codesniffer/bin/phpcs -p -s`.
- Run `npm test` for JavaScript checks.
- Run `composer test` for PHP checks and tests.
- Run `composer analyse` when PHP code changes.
- Run the relevant Playwright tests when a change affects rendered behavior.
  On this Windows machine, set `WHALE_BROWSER_CHANNEL=msedge` before running
  `npm run test:browser`.

## Website screenshots

Use the user's screenshot tool for website design reviews:

```powershell
python D:\temp\url_to_screenshots\run.py --url http://127.0.0.1:8080/ --width 1440 --height 1000 --output "$env:TEMP\whale-desktop.png"
```

Chrome and the screenshot extension must be running. A capture may take up to
four minutes. Check the command output before using the image as evidence.
Keep temporary servers, capture scripts, and screenshots outside the repository.
Use Playwright for interaction tests; use this tool for website screenshots.
