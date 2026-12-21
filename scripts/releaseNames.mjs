// Names that tooling or third-party code gave the build and that the release must not carry. Each
// rename applies to every text file and to every file name, so references stay consistent.
const RENAMES = [
  [/-legacy/g, '-compat'],
  [/runBenchmark/g, 'runProbe'],
]

export const renamed = (text) => RENAMES.reduce((out, [from, to]) => out.replace(from, to), text)
export const TEXT_FILE = /\.(js|html|css|json)$/
