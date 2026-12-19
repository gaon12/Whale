<?php

use MediaWiki\MediaWikiServices;

/** Resolve site defaults and each reader's external link choices. */
class WhaleExternalLinkPolicy {
	public const FLAGS = [
		'warning' => [ 'WhaleEnableExternalLinkWarning', true ],
		'warn-interwiki' => [ 'WhaleExternalLinkWarnInterwiki', false ],
		'warn-wiki-domain' => [ 'WhaleExternalLinkWarnWikiDomain', false ],
		'warn-subdomains' => [ 'WhaleExternalLinkWarnSubdomains', true ],
	];

	public static function getDefault( string $flag ): bool {
		[ $config, $default ] = self::FLAGS[$flag];
		return (bool)( $GLOBALS['wg' . $config] ?? $default );
	}

	/** @return array<string,bool|list<string>> */
	public static function forUser( User $user ): array {
		$lookup = MediaWikiServices::getInstance()->getUserOptionsLookup();
		$policy = [];
		foreach ( self::FLAGS as $flag => $unused ) {
			$policy[$flag] = (bool)$lookup->getOption(
				$user, 'whale-external-link-' . $flag, self::getDefault( $flag )
			);
		}
		$policy['warning'] = self::getDefault( 'warning' ) && $policy['warning'];
		$globalDomains = $GLOBALS['wgWhaleExternalLinkTrustedDomains'] ?? [];
		$globalDomains = is_array( $globalDomains ) ? array_filter( $globalDomains, 'is_string' ) : [];
		$personalDomains = self::parseDomains(
			$lookup->getOption( $user, 'whale-external-link-trusted-domains', '' )
		);
		$policy['trusted-domains'] = array_values( array_unique( array_merge( $globalDomains, $personalDomains ) ) );
		return $policy;
	}

	/** @return list<string> */
	public static function parseDomains( mixed $value ): array {
		if ( !is_string( $value ) ) {
			return [];
		}
		$lines = preg_split( '/\R/u', $value ) ?: [];
		return array_values( array_filter( array_map( 'trim', $lines ), static fn ( $line ) => $line !== '' ) );
	}

	public static function validateDomains( mixed $value ): bool|string {
		foreach ( self::parseDomains( $value ) as $domain ) {
			if ( !preg_match(
				'/^(?:\*\.)?[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?' .
				'(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)*\.?$/u', $domain
			) ) {
				return wfMessage( 'whale-pref-external-link-trusted-domains-invalid', $domain )->text();
			}
		}
		return true;
	}
}
