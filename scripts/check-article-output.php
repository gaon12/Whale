<?php

/** Check article output boundaries without starting MediaWiki. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../WhaleHooks.php';
require_once __DIR__ . '/../WhaleArticleDecorator.php';

$title = new MediaWiki\Title\Title();
foreach ( [
	[ [], true ],
	[ [ 'oldid' => '12' ], true ],
	[ [ 'diff' => 'next' ], false ],
	[ [ 'diff' => '0' ], false ],
	[ [ 'diff' => '' ], false ],
	[ [ 'veaction' => 'edit' ], false ],
	[ [ 'action' => 'edit' ], false ],
	[ [ 'action' => 'submit' ], false ],
	[ [ 'action' => 'history' ], false ],
] as [ $params, $expected ] ) {
	$request = new class( $params ) extends WebRequest {
		/** @param array<string,string> $params */
		public function __construct( private array $params ) {
		}

		public function getVal( string $name, ?string $default = null ): ?string {
			return $this->params[$name] ?? $default;
		}

		public function getCheck( string $name ): bool {
			return array_key_exists( $name, $this->params );
		}
	};
	if ( WhaleHooks::isArticleView( $title, $request ) !== $expected ||
		WhaleHooks::isArticleView( null, $request )
	) {
		throw new RuntimeException( 'Only article views, including old revisions, should enable article controls.' );
	}
	if ( $expected ) {
		continue;
	}
	$out = new class( $title, $request ) extends OutputPage {
		public function __construct( private MediaWiki\Title\Title $title, private WebRequest $request ) {
		}

		public function getTitle(): ?MediaWiki\Title\Title {
			return $this->title;
		}

		public function getRequest(): WebRequest {
			return $this->request;
		}

		public function getSkin(): ?Skin {
			return new class extends Skin {
				public function getSkinName(): string {
					return 'whale';
				}

				public function getUser(): User {
					throw new RuntimeException( 'Skipped views must return before reading user preferences.' );
				}
			};
		}
	};
	$html = '<h2 id="heading">Heading</h2><table><tr><td> </td></tr></table>';
	$original = $html;
	WhaleHooks::onOutputPageBeforeHTML( $out, $html );
	if ( $html !== $original ) {
		throw new RuntimeException( 'Diffs and editors must keep the original HTML without DOM decoration.' );
	}
}

$special = new class extends MediaWiki\Title\Title {
	public function getNamespace(): int {
		return NS_SPECIAL;
	}
};
if ( WhaleHooks::isArticleView( $special, new WebRequest() ) ) {
	throw new RuntimeException( 'Special pages must not enable article controls.' );
}
