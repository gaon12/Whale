# Bundled DiceBear files

This directory contains the production avatar dependencies shipped with Whale.
The lock file records their exact versions. The `vendor` directory is tracked
in Git so wiki servers can use the skin without running Composer.

Keep the upstream source files, licenses, and notices unchanged. Maintainers
can update this bundle with:

```bash
composer --working-dir=resources/avatar update --no-dev --prefer-dist --optimize-autoloader
composer --working-dir=resources/avatar validate --strict
composer --working-dir=resources/avatar audit --locked
```

Commit the lock file and the complete updated `vendor` directory together.
Run Whale's avatar and MediaWiki integration checks before shipping an update.
