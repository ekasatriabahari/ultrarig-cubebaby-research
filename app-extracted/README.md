# UltraRig ASAR extraction

Extracted application files belong in `app-extracted/`, preserving their original paths.

## Extract

From the repository root:

```sh
python tools/extract_asar.py resources/app.asar app-extracted
```

Then inspect `app-extracted/www/index.html` and `app-extracted/lib/`.

This script extracts the archive without installing dependencies. The extracted files are not included in this commit because the upload could not be transferred directly from the chat workspace to GitHub.
