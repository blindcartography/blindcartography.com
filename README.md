# blindcartography.com

The register of Echo Bloom. Blind Cartography is the system that orders Echo Bloom's work: every song, recording, film, notebook page and object is classed, numbered and entered, with its relations to the rest. It is also the label that issues the records.

## How the site works

- **The register sheet is the source.** The site reads the register's Public tab, published to the web as CSV, every time a page opens. Adding or changing a row in the sheet changes the site within a few minutes. Nothing here needs editing for that.
- **Nothing private is in this repository.** The Public tab already withholds private titles, and the site shows only what that tab contains. Never commit drafts, private notes, Drive links or anything else that isn't ready to be public: everything committed here stays in the history for good.
- **Every number has an address.** `blindcartography.com/B.2026.0048-CL` and `blindcartography.com/BC001` both work. GitHub Pages sends any address it has no file for to `404.html`, which hands a register number to the home page; the home page shows that entry and puts the address back in the browser.

## The files

| File | What it is |
| --- | --- |
| `index.html` | The home page |
| `404.html` | The page for addresses without a file; passes register numbers to the home page |
| `styles.css` | The look: specimen labels, ledgers, figures |
| `app.js` | Reads the register and fills in the counts, the classification, the newest entries, the issued records and the entry at the address |
| `CNAME` | Tells GitHub Pages the site lives at blindcartography.com |

To change the register's address, edit `REGISTER_CSV` near the top of `app.js`.

## Editing

Open a file on GitHub, click the pencil, make the change, and commit. The site updates within a minute or two.

## Licenses

- **Code** (`index.html`, `404.html`, `styles.css`, `app.js`): MIT. See `LICENSE`.
- **Writing and register data** (the text of the site and, later, the release monographs and index pages): [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Credit "Blind Cartography" with a link to blindcartography.com.
- **Music, recordings, lyrics, artwork and photographs**: all rights reserved by their owners, unless a page says otherwise. Some belong to other artists and photographers and are not ours to license.

## Contact

registrar@blindcartography.com
