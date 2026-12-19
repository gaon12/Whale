# Avatar runtime

Whale includes the DiceBear PHP runtime and its dependencies under
`resources/avatar/vendor`. A normal `git clone` or `git pull` includes these
files. The wiki server does not need Composer, Node.js, a build step, or access
to an avatar API. MediaWiki and Whale require PHP 8.3 or later.

`src/WhaleAvatar.php` loads this bundled autoloader when the registered user's
menu needs an avatar. The default style is `identicon`. The existing
`$wgWhaleAvatarStyle` and `$wgWhaleAvatarOptions` settings still work. The
style definitions and their license information are included in the bundle.

The root `composer.json` installs development tools only. Its `vendor`
directory is not needed on the wiki server. Do not delete or exclude the
different `resources/avatar/vendor` directory when deploying Whale.

## Saved avatars

Drawing an avatar can take a noticeable part of a page view. Whale saves each
finished avatar in MediaWiki's main object cache for one day. The same user,
style, and options reuse the saved picture. Changing any of them creates a new
one, so no cache purge is needed. The avatar library is not loaded when a saved
picture exists.

This needs a working `$wgMainCacheType`. Without a main cache, Whale still
draws the avatar on every page view. `composer test:renderers` checks reuse.

## Verify an installation

Run this from the skin directory:

```bash
php scripts/check-avatar.php
```

The check generates SVG avatars with the default style, custom options, an
alternate style, and an invalid style that must fall back to `identicon`.
It exits with code 0 on success. No root Composer autoloader is used.

The MediaWiki integration jobs install the skin without a root `vendor`
directory. After logging into their disposable wiki, browser tests check that
the profile image is an SVG data URI and that the browser has decoded it.

## Update the bundle

Only maintainers need Composer for this step:

```bash
composer --working-dir=resources/avatar update --no-dev --prefer-dist --optimize-autoloader
composer --working-dir=resources/avatar validate --strict
composer --working-dir=resources/avatar audit --locked
php scripts/check-avatar.php
```

Increase `AVATAR_VERSION` in `src/WhaleAccountRenderer.php` when the new library
draws avatars differently. This stops Whale from reusing old pictures.

Commit the updated lock file and all changed runtime files together. Keep the
upstream licenses and notices. Do not hand-edit third-party source files or
generated Composer autoload files. Run the normal formatting, lint, PHP, and
browser checks before committing. CI also validates and audits the bundle's
locked dependencies.
