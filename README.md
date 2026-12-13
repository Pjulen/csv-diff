# CSV Diff

Compare two CSV exports in your browser. Choose a shared key such as a product SKU to see added and removed rows, changed cells, and duplicate keys.

[**Open the demo**](https://pjulen.github.io/csv-diff/) · Includes two sample inventory exports.

## How matching works

- File processing happens in the browser. The app has no backend, analytics or file uploads.
- The parser accepts UTF-8 files up to 5 MB each, with comma, semicolon or tab separators and a header row. Quoted cells can include separators, quotes and line breaks.
- Keys are case-sensitive and surrounding whitespace is trimmed. Other cells are compared as text, so leading zeros and empty values are preserved.
- Duplicate keys on either side are grouped together. The results show the record positions in each file so you can resolve the ambiguity before comparing again. Rows with empty keys are reported separately.
- Column order does not matter. A missing column is distinct from an empty cell. Record numbers count nonblank CSV records, including the header.

## Run locally

Requires Node.js 22 for tests and a local static server for the app. For example, with Python installed:

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://127.0.0.1:8000). Run the tests without installing dependencies.

```sh
npm test
```

The [parser and comparison logic](docs/diff.js) run independently of the [browser interface](docs/app.js).

## Credits

Initial implementation by Codex for Julen Peláez's portfolio.
