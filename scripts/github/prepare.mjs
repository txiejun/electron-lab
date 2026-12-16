// Send only validated scalar values to Actions. Notes stay in Markdown.
import { appendFileSync } from 'node:fs'
import { plan, releases, summary, git } from './plan.mjs'
const { mode, version, run, body } = plan(releases())
summary('## ' + mode + ' v' + version + ' · ' + git('rev-parse', 'HEAD') + '\n\n' + body)
appendFileSync(
  process.env.GITHUB_OUTPUT,
  'mode=' + mode + '\nversion=' + version + '\nrun=' + (run || '') + '\n'
)
