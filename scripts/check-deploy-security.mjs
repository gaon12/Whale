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

// Split the jobs so a setting in another job cannot satisfy these checks.
const getJob = (name) => {
	const job = workflow.match(
		new RegExp(`^  ${name}:\\n(?<body>(?:(?: {4}.*)?\\n)+)`, 'm'),
	)?.groups?.body;
	assert.ok(job, `The deploy workflow must define the ${name} job.`);
	return job;
};
const qualityJob = getJob('quality');
const deployJob = getJob('deploy');
assert.match(
	qualityJob,
	/^ {4}uses: \.\/\.github\/workflows\/lint\.yml$/m,
	'Deployment must reuse the shared quality checks.',
);
assert.doesNotMatch(
	qualityJob,
	/^ {4}(?:if|continue-on-error):/m,
	'Quality checks must run on every main push and must not hide failures.',
);
assert.match(
	deployJob,
	/^ {4}needs: quality$/m,
	'Deployment must wait for the quality checks to pass.',
);
assert.doesNotMatch(
	deployJob,
	/always\(\)|failure\(\)|cancelled\(\)/,
	'Deployment must not bypass a failed or cancelled quality check.',
);

const qualityWorkflow = readFileSync('.github/workflows/lint.yml', 'utf8');
assert.match(
	qualityWorkflow,
	/^ {2}workflow_call:$/m,
	'The deploy workflow must be able to call the quality checks.',
);
