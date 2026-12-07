# The microbenchmark table of ruby/ruby.wasm#675, in ms, each the median of four runs: ruby.wasm 2.10.1's module, which
# bin/build downloads, then build.sh's Asyncify with the jumps patch, JSPI, and JSPI without spilling, which runs
# idle.rb, collecting between workloads outside the timing.
#   ruby wasm/experiments/without-asyncify/table.rb JUMPS/ruby JSPI/ruby IDLE/ruby
require 'open3'

HERE = __dir__
OFFICIAL = File.join(HERE, '../../../build/runtime/wasi-4.0/ruby-4.0-wasm32-unknown-wasip1-full/usr/local/bin/ruby')
ROWS = ['sales node', 'Hash[str] 200k', 'Array#each 200k', 'while over Array 200k', 'alloc 300k objects', 'ensure x200k',
        'raise/rescue x20k', 'catch/throw x20k'].freeze
jumps, jspi, idle = ARGV
abort 'Usage: table.rb JUMPS/ruby JSPI/ruby IDLE/ruby' unless idle

# Each workload's time, by name, from one run of each script.
def times(runner, ruby, scripts)
  scripts.each_with_object({}) do |script, all|
    out, = Open3.capture2e('node', File.join(HERE, runner), ruby, File.join(HERE, 'bench'), script)
    out.scan(/^(.+?)\s{2,}([\d.]+)$/) { |name, ms| all[name.strip] = ms.to_f }
  end
end

columns = { 'ruby.wasm 2.10.1' => ['run.js', OFFICIAL, %w[bench.rb hash.rb]], 'Asyncify + jumps patch' => ['run.js', jumps, %w[bench.rb hash.rb]],
            'JSPI' => ['run-jspi.js', jspi, %w[bench.rb hash.rb]], 'JSPI, idle GC' => ['run-jspi.js', idle, %w[idle.rb]] }
medians = columns.transform_values do |runner, ruby, scripts|
  runs = Array.new(4) { times(runner, ruby, scripts) }
  ROWS.to_h { |row| [row, runs.map { it.fetch(row) }.sort[1..2].sum / 2] }
end

puts "| What | #{columns.keys.join(' | ')} |", "|#{' --- |' * (columns.size + 1)}"
ROWS.each { |row| puts "| #{row} | #{medians.values.map { format('%.0f', it[row]) }.join(' | ')} |" }
