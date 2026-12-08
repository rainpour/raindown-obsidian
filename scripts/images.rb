#!/usr/bin/env ruby
# frozen_string_literal: true

# Draws Components' and Blocks' and Live Lists' images into EDITION/repository/images with headless Chrome then
# shrinks them with pngquant as GitHub serves them as they are.
#   brew install pngquant
#   scripts/images.rb
require 'cgi'
require 'English'
require 'fileutils'
require 'tmpdir'

ROOT = File.expand_path('..', __dir__)
CHROME = ENV.fetch('CHROME', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
ACCENT = '#6cb6ff'
OBSIDIAN = 'In Obsidian'
GITHUB = 'On GitHub'

CSS = <<~CSS
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1920px;height:1200px;background:linear-gradient(135deg,#14243d 0%,#0f1522 60%,#0b0e14 100%);font-family:-apple-system,'Helvetica Neue',sans-serif;color:#eee;padding:70px 90px;display:flex;flex-direction:column;justify-content:center}
  h1{font-size:72px;font-weight:700;letter-spacing:-1px}
  h1 em{font-style:normal;color:#{ACCENT}}
  p.sub{font-size:34px;color:#b4bfcf;margin-top:16px;margin-bottom:56px}
  p.sub code{font-family:'SF Mono',Menlo,monospace;font-size:30px;color:#{ACCENT};background:rgba(108,182,255,.12);padding:2px 10px;border-radius:7px}
  .row{display:flex;gap:44px;align-items:stretch}
  .arrow{align-self:center;font-size:64px;color:#{ACCENT}}
  .vs{align-self:center;font-size:40px;font-weight:700;color:#8b98ad}
  .pane{flex:1;border-radius:18px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55);display:flex;flex-direction:column;min-width:0}
  .pane.wide{flex:1.6}
  .bar{height:58px;display:flex;align-items:center;padding:0 26px;font-size:22px;gap:12px}
  .dots{display:flex;gap:9px;margin-right:12px}.dots i{width:14px;height:14px;border-radius:50%;display:block;background:#555}
  .label{margin-left:auto;font-size:18px;letter-spacing:1.5px;text-transform:uppercase;opacity:.65}
  .ob{background:#1e1e1e}.ob .bar{background:#262626;color:#cfcfcf;border-bottom:1px solid #333}
  .ob .body{padding:44px 52px 52px;font-size:34px;line-height:1.6;color:#dcddde}
  .gh{background:#fff}.gh .bar{background:#f6f8fa;color:#1f2328;border-bottom:1px solid #d1d9e0}
  .gh .body{padding:44px 52px 52px;font-size:34px;line-height:1.6;color:#1f2328}
  .d{font-family:'SF Mono',Menlo,monospace;font-size:29px;color:#{ACCENT}}
  .ob .d{background:rgba(108,182,255,.12);padding:3px 10px;border-radius:7px}
  .code{font-family:'SF Mono',Menlo,monospace;font-size:29px}
  .fm{font-family:'SF Mono',Menlo,monospace;font-size:28px;color:#8a8a8a}
  .yaml{color:#a9a9a9;line-height:1.55;white-space:pre}
  .id{color:#6c6c6c}
  .new{background:rgba(120,220,140,.14);border-radius:6px;padding:0 6px}
  .out{border-left:4px solid rgba(108,182,255,.45);padding-left:18px;margin:10px 0 26px}
  ul{margin-left:34px}ul ul{margin-left:34px}
  a{color:#{ACCENT};text-decoration:none}.gh a{color:#0969da}
  table{border-collapse:collapse;margin-top:6px;font-size:31px}
  td,th{border:1px solid #444;padding:8px 18px;text-align:left}.gh td,.gh th{border-color:#d1d9e0}
  .gap{height:24px}
  .title{font-size:40px;font-weight:700;margin-bottom:18px}
  .raw{font-family:'SF Mono',Menlo,monospace;font-size:29px;color:#59636e}
  .x{color:#cf222e;font-size:28px;margin-top:12px}
  .cover{width:60px;border-radius:4px;vertical-align:top}
  .code{overflow-wrap:anywhere}
  .tight .d,.tight .code{font-size:23px}.tight .d{white-space:nowrap}
CSS

# A note's window in Obsidian or on GitHub.
Pane = Data.define(:kind, :title, :body, :label, :wide) do
  def self.obsidian(title, body, wide: false) = new(:ob, title, body, OBSIDIAN, wide)
  def self.github(title, body) = new(:gh, title, body, GITHUB, false)

  def html
    dots = kind == :gh ? '<span class="dots"><i></i><i></i><i></i></span>' : ''
    %(<div class="pane #{kind}#{' wide' if wide}"><div class="bar">#{dots}#{title}<span class="label">#{label}</span></div>) +
      %(<div class="body">#{body}</div></div>)
  end
end

# An image with its heading and a caption whose `code` is styled as code and the panes it shows.
Image = Data.define(:path, :heading, :caption, :panes, :between) do
  def self.arrow(path, heading, caption, *panes) = new(path, heading, caption, panes, '<div class="arrow">→</div>')
  def self.versus(path, heading, caption, *panes) = new(path, heading, caption, panes, '<div class="vs">vs</div>')

  def html
    caption_html = CGI.escapeHTML(caption).gsub(/`([^`]+)`/, '<code>\1</code>')
    %(<!doctype html><meta charset="utf-8"><style>#{CSS}</style><h1>#{heading}</h1><p class="sub">#{caption_html}</p>) +
      %(<div class="row">#{panes.map(&:html).join(between)}</div>)
  end

  def draw(folder)
    page = File.join(folder, "#{File.basename(File.dirname(path, 3))}-#{File.basename(path, '.png')}.html")
    File.write(page, html)
    FileUtils.mkdir_p(File.dirname(path))
    system(CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
           '--window-size=1920,1200', "--screenshot=#{path}", "file://#{page}", exception: true, out: File::NULL, err: File::NULL)
    shrink
    puts path.delete_prefix("#{ROOT}/")
  end

  # pngquant exits with 98 or 99 when it leaves an image as it is as it'd be larger or worse.
  def shrink
    return if system('pngquant', '--force', '--skip-if-larger', '--strip', '--quality=80-95', '--ext', '.png', path)
    raise "pngquant couldn't shrink #{path}" unless [98, 99].include?($CHILD_STATUS.exitstatus)
  end
end

def image_path(edition, number) = File.join(ROOT, edition, 'repository', 'images', "#{number}.png")
def directive(text) = %(<span class="d">#{CGI.escapeHTML(text)}</span>)
def output(html) = %(<div class="out">#{html}</div>)
def links(*names) = "<ul>#{names.map { "<li>#{it}</li>" }.join}</ul>"
def link(name) = "<a>#{name}</a>"
def changed(html) = %(<span class="new">#{html}</span>)

def components
  books = [%w[Dune 9780441172719 5], %w[Piranesi 9781635575637 4], %w[Hyperion 9780553283686 5]]
  cover_url = 'https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg'
  cover = ->(isbn) { %(<img class="cover" src="#{cover_url.sub("{isbn}", isbn)}">) }
  star = ->(title, rating) { "★ #{rating}/5 · <b>#{title}</b>" }
  template = ->(*lines) { %(<div class="tight"><div class="fm">---<br>rating: 0<br>---</div><div class="gap"></div><span class="code">#{lines.join("<br>")}</span></div>) }
  uses = ->(shown, count = 3, isbn: true) { %(<div class="tight">) + books.first(count).map { |title, number, rating| directive("Book: title: #{title}#{" isbn: #{number}" if isbn} rating: #{rating}") + output(shown.call(title, number, rating)) }.join + '</div>' }
  wrapped = ->(title, isbn, rating) { directive("<!-- Book: title: #{title} isbn: #{isbn} rating: #{rating} -->") + output("#{cover.call(isbn)}<br>#{star.call(title, rating)}") + directive('<!-- :Book -->') + %(<div class="gap"></div>) }
  [
    Image.arrow(image_path('components', 1), 'Write a snippet <em>once</em>', 'A component is a note in your `Components` folder with `{variables}` in it.',
                Pane.obsidian('Components/Book.md', template.call('★ {rating}/5 · **{title}**')),
                Pane.obsidian('Read in 2026.md', uses.call(->(title, _isbn, rating) { star.call(title, rating) }, isbn: false), wide: true)),
    Image.arrow(image_path('components', 2), 'Edit it and <em>every note</em> updates', 'Add a book cover to the component and each use of it is written again.',
                Pane.obsidian('Components/Book.md', template.call(changed("![{title}|80](#{cover_url})"), '★ {rating}/5 · **{title}**')),
                Pane.obsidian('Read in 2026.md', uses.call(->(title, isbn, rating) { changed(cover.call(isbn)) + '<br>' + star.call(title, rating) }, 2), wide: true)),
    Image.arrow(image_path('components', 3), 'Plain Markdown <em>everywhere</em>', 'Wrapped in a comment only the output shows on GitHub and in other apps.',
                Pane.obsidian('Read in 2026.md', %(<div class="tight">#{wrapped.call(*books[0])}#{wrapped.call(*books[1])}</div>), wide: true),
                Pane.github('Read in 2026.md', books.first(2).map { |title, isbn, rating| "<p>#{cover.call(isbn)} #{star.call(title, rating)}</p>" }.join(%(<div class="gap"></div>))))
  ]
end

def blocks
  meeting = ->(ship, support) { %(<div class="title">Meeting</div><ul><li>#{ship} <span class="id">^ship</span><ul><li>#{support}</li></ul></li><li>Drop the legacy importer</li></ul>) }
  update = ->(ship, support) { %(<div class="title">This week</div>) + directive('Block: [[Meeting notes#^ship]]') + output("<ul><li>#{ship}<ul><li>#{support}</li></ul></li></ul>") }
  [
    Image.arrow(image_path('blocks', 1), 'Copy a block <em>into another note</em>', 'Give a block an ID and `Block:` copies it into any note.',
                Pane.obsidian('Meeting notes.md', meeting.call('Ship v2 on Friday', 'Tell support first')),
                Pane.obsidian('Weekly update.md', update.call('Ship v2 on Friday', 'Tell support first'))),
    Image.arrow(image_path('blocks', 2), 'Edit the original and <em>the copy follows</em>', 'Every copy of a block is written again when its note changes.',
                Pane.obsidian('Meeting notes.md', meeting.call(changed('Ship v2 on Monday'), changed('Tell support and sales first'))),
                Pane.obsidian('Weekly update.md', update.call(changed('Ship v2 on Monday'), changed('Tell support and sales first')))),
    Image.versus(image_path('blocks', 3), 'Embeds that work <em>outside Obsidian</em>', 'On GitHub and to AI agents an embed is a bare link. A copied block is the text itself.',
                 Pane.github('Weekly update.md · with an embed', '<p class="raw">![[Meeting notes#^ship]]</p><p class="x">✗ Only the link</p>'),
                 Pane.github('Weekly update.md · with Blocks', '<p>Block: [[Meeting notes#^ship]]</p><ul><li>Ship v2 on Friday<ul><li>Tell support first</li></ul></li></ul>'))
  ]
end

def lists
  reading = ->(*books) { %(<div class="title">Reading</div>) + directive('List: folder: Books') + output(links(*books)) + directive('List: tags: scifi') + output(links(link('Dune'), link('The Expanse'))) }
  books = [['Piranesi', 'Susanna Clarke', 5], ['Dune', 'Frank Herbert', 4], ['The Expanse', 'James S. A. Corey', 4]]
  table = '<table><tr><th>name</th><th>author</th><th>rating</th></tr>' + books.map { |name, author, rating| "<tr><td>#{link(name)}</td><td>#{author}</td><td>#{rating}</td></tr>" }.join + '</table>'
  base = <<~YAML.chomp
    filters:
      and:
        - file.inFolder("Books")
        - file.mtime > now() - "1 year"
    views:
      - type: table
        order: [file.name, author, rating]
        sort:
          - property: rating
            direction: DESC
  YAML
  shelf = %w[Dune Piranesi The\ Expanse].map { link(it) }
  [
    Image.arrow(image_path('lists', 1), 'Lists that <em>keep themselves up to date</em>', '`List:` lists the notes in a folder or with a tag as plain Markdown links.',
                Pane.obsidian('Reading.md', reading.call(*shelf)),
                Pane.obsidian('Reading.md · a note added', reading.call(*shelf, changed(link('The Overstory'))))),
    Image.arrow(image_path('lists', 2), 'Write out <em>your bases</em>', 'Keep building views in Bases and `List:` writes their results into your note.',
                Pane.obsidian('Books.base', %(<div class="fm yaml">#{CGI.escapeHTML(base)}</div>)),
                Pane.obsidian('Reading.md', directive('List: [[Books.base]]') + output(table))),
    Image.versus(image_path('lists', 3), 'Lists that work <em>outside Obsidian</em>', 'On GitHub and to AI agents a base is a link. A written list is the list itself.',
                 Pane.github('Reading.md · with a base embed', '<p class="raw">![[Books.base]]</p><p class="x">✗ Only the link</p>'),
                 Pane.github('Reading.md · with Live Lists', "<p>List: [[Books.base]]</p>#{table}"))
  ]
end

abort 'Install pngquant first with: brew install pngquant' unless system('pngquant', '--version', out: File::NULL)
Dir.mktmpdir { |folder| [*components, *blocks, *lists].each { it.draw(folder) } }
