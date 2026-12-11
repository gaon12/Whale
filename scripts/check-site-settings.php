<?php

/** Check configuration timing against the extension array merge contract. */
$wgScriptPath = '/w';
$wgExtensionFunctions = [];
$wgExtractsRemoveClasses = [ '.site-custom' ];
require_once __DIR__ . '/../docs/examples/gaonwiki-performance.php';

$logoVersion = substr( hash_file( 'sha256', __DIR__ . '/../img/gaonwiki-logo-384.webp' ), 0, 12 );
if ( parse_url( $wgWhaleNavBarLogoImage, PHP_URL_QUERY ) !== $logoVersion ) {
	throw new RuntimeException( 'The logo URL version must match its bytes so long-lived caches can update safely.' );
}

// ExtensionRegistry exports numeric arrays as defaults followed by local entries.
// Include div and duplicate selectors to exercise the production failure.
$defaults = [ 'table', 'div', 'figure', 'script', 'style', 'sup.reference', '.noexcerpt', '.toc' ];
$wgExtractsRemoveClasses = array_merge( $defaults, $wgExtractsRemoveClasses );
if ( !in_array( 'div', $wgExtractsRemoveClasses, true ) ) {
	throw new RuntimeException( 'The test must include the broad rule before extension callbacks run.' );
}
foreach ( $wgExtensionFunctions as $callback ) {
	$callback();
}
if ( in_array( 'div', $wgExtractsRemoveClasses, true ) ||
	!in_array( '.site-custom', $wgExtractsRemoveClasses, true ) ||
	array_diff( array_diff( $defaults, [ 'div' ] ), $wgExtractsRemoveClasses ) !== [] ||
	count( $wgExtractsRemoveClasses ) !== count( array_unique( $wgExtractsRemoveClasses ) )
) {
	throw new RuntimeException( 'Remove only the generic div rule after registration and preserve other exclusions.' );
}
$once = $wgExtractsRemoveClasses;
foreach ( $wgExtensionFunctions as $callback ) {
	$callback();
}
if ( $once !== $wgExtractsRemoveClasses ) {
	throw new RuntimeException( 'The configuration adjustment must be idempotent.' );
}
