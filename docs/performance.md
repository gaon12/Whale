# Page delivery and site settings

Whale uses system fonts by default, reserves both mobile header rows from the
early `client-js` class, and reserves recent-feed space. These changes are part
of the skin. See [Frontend dependencies](frontend-dependencies.md) for settings
and focused tests.

## Built-in defaults

Load and select the skin in `LocalSettings.php`:

```php
wfLoadSkin( 'Whale' );
$wgDefaultSkin = 'whale';
```

No site profile is required. System fonts, stable recent-feed space, compact
mobile navigation, and canonical fallback links are enabled by default. Existing
SEO extensions and explicit overrides are respected. The skin uses MediaWiki's
site name and public URL; it does not set a domain or change global debugging
settings. Keep detailed production errors in protected server logs through your
normal MediaWiki administration policy.

The navbar uses an optional `WhaleNavBarLogoImage` override, then the configured
`Logos.wordmark.src`, `Logos.svg`, `Logos.1x`, or legacy `Logo`. With none configured,
it uses the bundled Whale image. It never selects another wiki's branding.
CSS contains the whole image at any aspect ratio before and after JavaScript
loads. The browser does not crop transparent padding or enlarge the image after
decoding it. This prevents late logo and menu size changes. A tightly cropped
wordmark can provide a larger visible logo without changing size after loading.
A configured wordmark or SVG avoids downloading a large raster logo.
The skin does not fetch remote images on the server or rewrite original files.
Use small logo variants in MediaWiki's standard logo settings when available.

Descriptions use the optional TextExtracts extension. If it is already enabled,
no additional skin configuration is needed. Whale adjusts its exclusions after
extension registration so lead text inside Parsoid div containers is retained.
See [Page descriptions](page-description.md) for extension installation, optional
control over filtering, and cache checks. Other default and local exclusions are
preserved. Keep a visible introductory paragraph before the first heading.

## Removing the old settings include

The old `docs/examples/gaonwiki-performance.php` file is now an empty compatibility
file. It remains only so an existing `require_once` does not break a wiki during
an update. Remove that `require_once` line from `LocalSettings.php` after updating;
do not copy its old settings. The skin no longer assigns a site-specific domain,
logo URL, or debugging policy. If old profile values were copied into
`LocalSettings.php`, remove those copied overrides separately to use the defaults.
Keep unrelated site settings and extension activation lines.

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

Run format and lint checks before the related unit and browser tests.
`composer test:renderers` checks logo selection using unrelated example sites.
The logo browser test checks square, wide, and tall artwork at mobile and desktop
widths, with and without JavaScript. `composer test:site-settings` checks automatic
TextExtracts setup and the empty compatibility include.

Measure the same public URL, device preset, and tool version before and after.
Record status codes, warnings, LCP, CLS, blocking time, bytes, and font requests.
Keep local Lighthouse results separate from PageSpeed's remote results and
28-day user experience data. Temporary reports belong outside the repository.
