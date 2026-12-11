# Page delivery and site settings

Whale uses system fonts by default, prepares the compact mobile bar from the
early `client-js` class, and reserves recent-feed space. These changes are part
of the skin. See [Frontend dependencies](frontend-dependencies.md) for settings
and focused tests.

## Gaon Wiki logo and settings

The existing site logo is 4096 by 2089 pixels and 318,241 bytes. The supplied
`img/gaonwiki-logo-384.webp` preserves its aspect ratio and transparency at
384 by 196 pixels and 12,688 bytes. Its site-profile URL includes a content hash,
which selects the long cache lifetime and separates it from old CDN responses.
Update that hash when replacing the image; `composer test:site-settings` checks
that it matches the actual file. It is intended for the small navbar, not a
large sharing preview. The original site image remains unchanged. Its source is
<https://www.gaonwiki.com/w/logo.png>, SHA-256
`0d5a500e56460f35619abb585927aa276b6a228aa27e9ce37b70a688f8e7cab0`.
It was resized with sharp-cli, WebP quality 90:

```sh
npx --yes --package=sharp-cli sharp -i logo.png -o gaonwiki-logo-384.webp -f webp --quality 90 resize 384
```

The optional [Gaon Wiki settings](examples/gaonwiki-performance.php) select this
logo, enable the core canonical link, keep system fonts and stable feeds, adjust
TextExtracts exclusions, and hide detailed exceptions from public error pages.
They are specific to this site; the skin does not load them automatically.
Review existing local overrides first, then add this line last in
`LocalSettings.php`, after enabling TextExtracts:

```php
require_once __DIR__ . '/skins/Whale/docs/examples/gaonwiki-performance.php';
```

To remove this include, first copy the settings you want to keep from the profile
into `LocalSettings.php`, including the TextExtracts callback. Then remove the
`require_once` line so the callback is not registered twice. Keeping those values
in the local file also lets the site manage them separately from skin updates.
Removing only the include can restore the previous logo, canonical, extract,
and exception-display settings. System fonts and stable feed space remain skin
defaults unless another local setting overrides them. Static asset cache rules
do not depend on this PHP include.

This repository does not contain the live `LocalSettings.php` or web server
configuration. Pushing the skin alone cannot select a replacement for a
site-configured logo or change those settings. After including the profile,
check the logo URL, the final canonical and description tags, and the TextExtracts
API result. Purge affected pages if extraction still uses old content.
The TextExtracts adjustment runs after extension registration because MediaWiki
would otherwise merge the default `div` exclusion back into the configured list.
Other default and site-specific exclusions are retained.
See [Page descriptions](page-description.md) for custom template exclusions and
the need for visible lead text before the first heading. Keep complete errors
available in protected server logs.

## Static file caching

The skin itself does not depend on Apache or Nginx. Static assets are served
directly by the web server with the same policy: seven days for ordinary URLs
and one year for URLs whose query consists of a hexadecimal resource version.
ResourceLoader appends such versions to the optional font URLs. Use a new
filename or version when a file changes. Unversioned URLs are not marked immutable.

Apache 2.4 can use the supplied `img/.htaccess` and `fonts/.htaccess` files when
`mod_headers` and `AllowOverride FileInfo` are enabled for those directories.
They match only public image or font extensions and do not cache PHP files.
If overrides are disabled, copy their `FilesMatch` blocks into the matching
`Directory` sections of the Apache host configuration. Run `apachectl configtest`
before reloading, then check actual HTTP headers because configtest does not
read per-request `.htaccess` files.

For Nginx, include the [cache map](cache/nginx-cache-map.conf) in the `http` block:

```nginx
include /var/www/html/w/skins/Whale/docs/cache/nginx-cache-map.conf;
```

Include the [asset location](cache/nginx-static-assets.conf) in the wiki's
`server` block. Adapt both the filesystem path and the `/w` URL prefix:

```nginx
include /var/www/html/w/skins/Whale/docs/cache/nginx-static-assets.conf;
```

This requires the correct existing document root. Run `nginx -t` before reloading.
`expires` sets the cache headers without changing `add_header` inheritance, so
existing security headers remain inherited. Other web servers can apply the
same policy to the public `fonts` and `img` directories.

Do not apply these rules to
wiki HTML, API responses, private uploads, or authenticated pages. Keep
MediaWiki's cache rules for ResourceLoader responses; its unversioned startup
and site-style requests have different update requirements.
Check an ordinary image URL and the same URL with `?abcde`: their Cache-Control
max-age values should be 604800 and 31536000. Check that the wiki HTML and API
responses keep their existing policy. Nginx does not read `.htaccess` files.

Cloudflare's deprecated-API warnings come from its injected challenge scripts.
Check updates and configuration with Cloudflare; the skin does not disable the
site's protection to raise an audit score. Unused CSS and JavaScript in a single
page audit can include menus, dialogs, editors, and extension code. Do not delete
them just because the initial main-page screen does not use them.

## Checking a release

Run format and lint checks before the related unit and browser tests. The logo
browser test verifies the asset's dimensions, byte budget, and mobile and desktop
navbar fit. PHP style checks include the optional settings example.

Measure the same public URL, device preset, and tool version before and after.
Record status codes, warnings, LCP, CLS, blocking time, bytes, and font requests.
Keep local Lighthouse results separate from PageSpeed's remote results and
28-day user experience data. Temporary reports belong outside the repository.
