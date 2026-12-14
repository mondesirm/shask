.PHONY: test build pack check

test:
	npm test

build:
	npm run build

pack:
	npm pack --dry-run

check: test build
	npm run check:docs
	npm pack --dry-run
