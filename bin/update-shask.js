#!/usr/bin/env node
import { updateCli } from '../dist/update-cli.js'

process.exit(updateCli(process.argv.slice(2)))
