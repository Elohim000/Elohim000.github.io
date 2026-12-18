'use strict'

const fs = require('node:fs')
const path = require('node:path')

const pinnedVersion = '2.9.0'
const requestOptions = '{ timeout: timeout },'
const boundedOptions = '{ timeout: timeout, signal: AbortSignal.timeout(timeout) },'
const httpError = 'if (response.statusCode < 200 || response.statusCode > 299) {'
const closeErrorResponse = 'response.destroy(); // Release the socket even when the error body is ignored.'
const handleResponseError = 'response.on("error", reject);'

function patchVersionCheck(source, version) {
  if (version !== pinnedVersion) {
    throw new Error('Recheck the Redefine version-check workaround before upgrading the theme.')
  }
  if (source.includes(boundedOptions) && source.includes(closeErrorResponse) &&
      source.includes(handleResponseError)) return source

  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const onResponse = ['(response) => {', '            ' + httpError].join(eol)
  const onResponseFixed = [
    '(response) => {',
    '            ' + handleResponseError,
    '            ' + httpError,
    '              ' + closeErrorResponse,
  ].join(eol)
  if (source.split(requestOptions).length !== 2 || source.split(onResponse).length !== 2 ||
      !source.includes('https://redefine-version.ohevan.com/api/v2/info')) {
    throw new Error('Redefine version-check source changed; review the CI workaround.')
  }
  return source.replace(requestOptions, boundedOptions).replace(onResponse, onResponseFixed)
}

if (require.main === module) {
  // Only patch npm's installed theme in this build, not source or published files.
  const pkg = require.resolve('hexo-theme-redefine/package.json', { paths: [process.cwd()] })
  const file = path.join(path.dirname(pkg), 'scripts', 'events', 'welcome.js')
  const source = fs.readFileSync(file, 'utf8')
  const next = patchVersionCheck(source, require(pkg).version)
  if (next !== source) fs.writeFileSync(file, next, 'utf8')
  console.log('Redefine version check: error connections closed; 3-second deadline applied.')
}

module.exports = { patchVersionCheck }

