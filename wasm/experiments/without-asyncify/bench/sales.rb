# Writes bench/sales.csv, a year of 20,000 orders, as raindown-benchmarks' Project#write_sales does, for bench.rb.
#   ruby wasm/experiments/without-asyncify/bench/sales.rb
REGIONS = %w[North South East West Central].freeze
PRODUCTS = %w[Notebook Pen Stapler Desk Chair Lamp Monitor Keyboard Mouse Headset Cable Dock Webcam Microphone Tablet].freeze
random = Random.new(1)
orders = Array.new(20_000) do
  date = format('2025-%<month>02d-%<day>02d', month: random.rand(1..12), day: random.rand(1..28))
  "#{date},#{REGIONS.sample(random:)},#{PRODUCTS.sample(random:)},#{random.rand(1..20)},#{format('%.2f', random.rand(2.0..400.0))}"
end
File.write(File.join(__dir__, 'sales.csv'), "date,region,product,units,price\n#{orders.join("\n")}\n")
