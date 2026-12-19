<?php

/** Check site defaults, personal overrides and trusted domain input. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleExternalLinkPolicy.php';
require_once __DIR__ . '/../src/WhaleArticleDecorator.php';
require_once __DIR__ . '/../src/WhaleHooks.php';

$user = new User();
$defaults = WhaleExternalLinkPolicy::forUser( $user );
if ( $defaults['warning'] !== true || $defaults['warn-interwiki'] !== false ||
	$defaults['warn-wiki-domain'] !== false || $defaults['warn-subdomains'] !== true
) {
	throw new RuntimeException( 'External warning defaults must preserve internal and interwiki navigation.' );
}
$GLOBALS['wgWhaleExternalLinkTrustedDomains'] = [ 'global.test', 12 ];
$GLOBALS['wgWhaleExternalLinkWarnInterwiki'] = true;
$user->testOptions = [
	'whale-external-link-warning' => '0',
	'whale-external-link-warn-interwiki' => '0',
	'whale-external-link-warn-wiki-domain' => '1',
	'whale-external-link-warn-subdomains' => '0',
	'whale-external-link-trusted-domains' => " personal.test \r\n*.children.test\n\nglobal.test",
];
$personal = WhaleExternalLinkPolicy::forUser( $user );
if ( $personal['warning'] !== false || $personal['warn-interwiki'] !== false ||
	$personal['warn-wiki-domain'] !== true || $personal['warn-subdomains'] !== false ||
	$personal['trusted-domains'] !== [ 'global.test', 'personal.test', '*.children.test' ]
) {
	throw new RuntimeException( 'Personal options must override defaults and add to the global trusted domains.' );
}
$GLOBALS['wgWhaleEnableExternalLinkWarning'] = false;
$user->testOptions['whale-external-link-warning'] = '1';
if ( WhaleExternalLinkPolicy::forUser( $user )['warning'] !== false ) {
	throw new RuntimeException( 'The site-wide disable must take precedence over the personal toggle.' );
}
foreach ( [ '', 'example.org', "*.example.org\n예시.test\nEXAMPLE.org.", "\r\n" ] as $input ) {
	if ( WhaleExternalLinkPolicy::validateDomains( $input ) !== true ) {
		throw new RuntimeException( 'Valid hostnames and explicit subdomain patterns must be accepted.' );
	}
}
foreach ( [ '*', 'https://example.org', 'example.org/path', 'user@example.org', 'bad..test', '-bad.test' ] as $input ) {
	if ( WhaleExternalLinkPolicy::validateDomains( $input ) === true ) {
		throw new RuntimeException( 'Paths, URLs and malformed hostnames must not become trusted domain entries.' );
	}
}
$preferences = [];
WhaleHooks::onGetPreferences( $user, $preferences );
if ( $preferences['whale-external-link-warn-interwiki']['default'] !== false ||
	$preferences['whale-external-link-trusted-domains']['default'] !== $user->testOptions['whale-external-link-trusted-domains']
) {
	throw new RuntimeException( 'The preference form must show saved personal choices rather than site defaults.' );
}
foreach ( array_keys( WhaleExternalLinkPolicy::FLAGS ) as $flag ) {
	if ( ( $preferences['whale-external-link-' . $flag]['section'] ?? null ) !== 'whale/link-security' ) {
		throw new RuntimeException( 'Each external link choice must be available in personal preferences.' );
	}
}
if ( ( $preferences['whale-external-link-trusted-domains']['validation-callback'] ?? null ) !==
	[ WhaleExternalLinkPolicy::class, 'validateDomains' ]
) {
	throw new RuntimeException( 'The personal trusted list must validate domain entries before saving.' );
}
