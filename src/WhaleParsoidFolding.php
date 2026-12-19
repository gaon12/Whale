<?php

use MediaWiki\Config\Config;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Node;
use Wikimedia\Parsoid\Ext\DOMProcessor;
use Wikimedia\Parsoid\Ext\ParsoidExtensionAPI;
use Wikimedia\Parsoid\Utils\DOMDataUtils;
use Wikimedia\Parsoid\Utils\DOMUtils;
use Wikimedia\Parsoid\Utils\WTUtils;

/** Render folding parameters while keeping Parsoid's original source metadata. */
class WhaleParsoidFolding extends DOMProcessor {
	public function __construct( private readonly Config $config ) {
	}

	/**
	 * @param ParsoidExtensionAPI $extApi
	 * @param Node $root
	 * @param array<string,mixed> $options
	 */
	public function wtPostprocess( ParsoidExtensionAPI $extApi, Node $root, array $options ): void {
		if ( $this->config->get( 'WhaleEnableFoldingBlocks' ) === false ) {
			return;
		}
		foreach ( DOMCompat::querySelectorAll( $root, '[typeof~="mw:Param"]' ) as $node ) {
			$parent = $node->parentNode;
			if ( !$parent || !DOMUtils::isAncestorOf( $root, $node ) ) {
				continue;
			}
			$data = DOMDataUtils::getDataParsoid( $node );
			$source = $data->src ?? '';
			if ( !str_contains( $source, '{{{#!folding' ) ) {
				continue;
			}
			$converted = WhaleFoldingParser::convert( $source );
			if ( $converted === $source ) {
				continue;
			}

			$siblings = WTUtils::getAboutSiblings( $node, DOMCompat::getAttribute( $node, 'about' ) );
			$extensions = $this->getExtensions( $siblings );
			$fragment = $extApi->wikitextToDOM( $converted, [ 'clearDSROffsets' => true ], true );
			// Cite may already have processed these nodes. Keep their handlers and reference IDs.
			foreach ( DOMCompat::querySelectorAll( $fragment, '[typeof]' ) as $extension ) {
				$key = DOMDataUtils::getDataParsoid( $extension )->src ?? '';
				if ( !empty( $extensions[$key] ) && DOMUtils::isAncestorOf( $fragment, $extension ) ) {
					$original = array_shift( $extensions[$key] );
					$extension->parentNode?->replaceChild( $original, $extension );
				}
			}

			$wrapper = $node->ownerDocument->createElement( 'div' );
			$wrapper->setAttribute( 'typeof', $node->getAttribute( 'typeof' ) );
			$wrapper->setAttribute( 'about', $node->getAttribute( 'about' ) );
			// The parameter stays opaque to HTML editors and serializes back to the authored syntax.
			DOMDataUtils::setDataParsoid( $wrapper, clone $data );
			DOMDataUtils::setDataMw( $wrapper, clone DOMDataUtils::getDataMw( $node ) );
			$wrapper->appendChild( $fragment );
			$parent->replaceChild( $wrapper, $node );
			foreach ( array_slice( $siblings, 1 ) as $sibling ) {
				DOMCompat::remove( $sibling );
			}
		}
	}

	/**
	 * @param list<Node> $siblings
	 * @return array<string,list<Element>>
	 */
	private function getExtensions( array $siblings ): array {
		$extensions = [];
		foreach ( $siblings as $sibling ) {
			$nodes = DOMCompat::querySelectorAll( $sibling, '[typeof]' );
			if ( $sibling instanceof Element ) {
				array_unshift( $nodes, $sibling );
			}
			foreach ( $nodes as $node ) {
				if ( !preg_match( '/\bmw:(?:Extension|DOMFragment\/sealed)\//', $node->getAttribute( 'typeof' ) ) ) {
					continue;
				}
				$source = DOMDataUtils::getDataParsoid( $node )->src ?? '';
				if ( $source !== '' ) {
					$extensions[$source][] = $node;
				}
			}
		}
		return $extensions;
	}
}
