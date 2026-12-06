# TODO

## Helping Components be found in search

Components' README and manifest description now use the words people search for. Obsidian's in-app search only matches a plugin's name, author and description in `community-plugins.json`. So the description matters most there.

- [ ] **Push** so CI copies `components/repository/README.md` to rainpour/obsidian-components.
- [ ] **Release** so the new description in `components/manifest.json` goes to Components' repository with its manifest.
- [ ] **Pull request to obsidianmd/obsidian-releases** that changes only the `components` description in `community-plugins.json` to match the manifest:
  ```
  Reusable templates that stay up to date. Write a block once in Markdown with variables and use it in any note. Edit it to update every note. For cards, callouts, headers and snippets.
  ```
  Keep " - This plugin has not been manually reviewed by Obsidian staff." on the end if the entry still has it.

## Lists

- [ ] **Write out an existing base.** `List: [[Books.base]]` writes a `.base` file's results into the note as Markdown. People keep the filters they built in Obsidian's Bases and the results are read by agents and GitHub too. Needs Raindown to read a base's YAML filters like `file.inFolder("Books")` and `file.hasTag("book")`.
