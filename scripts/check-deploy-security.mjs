import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');
assert.doesNotMatch(
	workflow,
	/ssh-keyscan/,
	'Deployment must not trust a key fetched from an unverified server.',
);
assert.match(
	workflow,
	/WHALE_DEPLOY_KNOWN_HOSTS: \$\{\{ secrets\.WHALE_DEPLOY_KNOWN_HOSTS \}\}/,
);
assert.match(
	workflow,
	/for name in [^\n]*WHALE_DEPLOY_KNOWN_HOSTS/,
	'The trusted host key must be required before deployment.',
);
assert.match(
	workflow,
	/printf '%s\\n' "\$WHALE_DEPLOY_KNOWN_HOSTS" > ~\/\.ssh\/known_hosts/,
);
assert.match(workflow, /StrictHostKeyChecking=yes/);
assert.match(workflow, /UserKnownHostsFile=~\/\.ssh\/known_hosts/);
assert.match(workflow, /BatchMode=yes/);
