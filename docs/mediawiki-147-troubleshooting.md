# MediaWiki 1.47 script warnings

## Deprecated web2017 polyfills

MediaWiki 1.47 keeps `web2017-polyfills` as an empty, deprecated module.
A match in `resources/Resources.php` is the core definition, not a caller.
Keep that definition. Calls can come from extensions, other skins, site
scripts, or an older cached module response.

Some extension and skin files on `REL1_47` still declare this dependency.
A grep match alone does not establish that the installed package is old or
that the current page loads the module.

Run this read-only command from the MediaWiki root to list registered modules
whose declared dependencies still include the shim:

```bash
cd /var/www/html/w
php maintenance/run.php eval <<'PHP'
$rl = MediaWiki\MediaWikiServices::getInstance()->getResourceLoader();
$context = new MediaWiki\ResourceLoader\Context($rl, new MediaWiki\Request\FauxRequest(['skin' => 'whale', 'lang' => 'ko']));
foreach ($rl->getModuleNames() as $name) if (in_array('web2017-polyfills', $rl->getModule($name)->getDependencies($context), true)) echo $name, PHP_EOL;
PHP
```

The eval console executes each physical input line separately. Keep the
`foreach` statement on one line; a multi-line block fails with `Unclosed '{'`.

This lists registered dependencies, including modules that the current page
does not load. Direct JavaScript calls to `mw.loader.using()` or
`mw.loader.load()` still need a source search:

```bash
grep -RInF --include='*.js' --include='*.json' --include='*.php' \
  --exclude-dir=vendor --exclude-dir=node_modules \
  'web2017-polyfills' extensions skins
```

Apply an upstream fix to the identified caller or remove the obsolete entry
from that caller's dependency declaration. Preserve the other dependencies
and valid JSON or PHP syntax. PHP files may generate JavaScript, so inspect
the surrounding code before changing them. Whale does not rewrite other
extensions' module definitions or suppress ResourceLoader warnings.

If the stack names VisualEditor but its installed files contain no match,
compare the actual `load.php` response in the browser's Network panel with
the server files. Disable the browser cache while DevTools is open and reload.
A page loaded with `debug=true` is also useful for checking fresh module
responses. The obsolete call may be in an older cached response.

If `git -C extensions/VisualEditor status` reports that there is no Git
repository, that folder is not a Git checkout. Use its installed package or
deployment source to apply the fix; `git pull` cannot update it. The manifest
can show its declared core requirement, though it does not identify an exact
source commit:

```bash
php -r '$m = json_decode(file_get_contents("extensions/VisualEditor/extension.json"), true, 512, JSON_THROW_ON_ERROR); echo $m["requires"]["MediaWiki"] ?? "Not declared", PHP_EOL;'
```

Upstream background: [T443153](https://phabricator.wikimedia.org/T443153).

## Cloudflare script issues

### ResourceLoader recovery

Whale's Rocket Loader fallback only fetches blocked scripts from the configured
`$wgLoadScript` origin and path. It requires the `only=scripts` and `modules`
parameters. A URL on another host, or another path named `load.php`, does not
qualify. The fallback rejects redirects instead of evaluating a redirected
response as script. Use the final ResourceLoader endpoint in `$wgLoadScript` if
the deployment normally redirects that URL. An explicitly configured CDN endpoint
is supported and still needs appropriate CORS and CSP settings.

The fallback preserves an existing runtime and callback queue. These checks
limit its script replay behavior; they do not replace the browser's CSP or
MediaWiki's HTML sanitization. Run `npm run test:browser --
tests/browser/recovery.spec.mjs` to check recovery, startup races, untrusted
endpoints, and redirect rejection.

### Analytics requests

`net::ERR_BLOCKED_BY_CLIENT` for `static.cloudflareinsights.com/beacon.min.js`
can come from an ad or tracking blocker. Cloudflare can inject this analytics
script into the response at its edge, so it may appear in the delivered HTML
without appearing in the server's PHP or JavaScript files.

If the analytics script is unwanted, disable automatic injection for the
hostname in Cloudflare Web Analytics. Changing Whale's templates does not
remove a script that Cloudflare adds after the server responds.

See Cloudflare's [beacon setup](https://developers.cloudflare.com/web-analytics/get-started/rum-beacon/)
and [blocker FAQ](https://developers.cloudflare.com/web-analytics/faq/).
