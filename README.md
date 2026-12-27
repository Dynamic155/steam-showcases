# steam-showcases

vixiie's Showcases: a site for browsing animated Steam profile art, putting your own name and tagline on it, previewing it live and downloading a ZIP that is ready to upload. Styled with the [Starri Night theme](https://github.com/Dynamic155/Starri-Night-Theme).

## Run it on your server

You need Docker with the Compose plugin.

```sh
git clone https://github.com/Dynamic155/steam-showcases.git
cd steam-showcases
cp .env.example .env     # then set PUBLIC_URL to your address
docker compose up -d --build
```

The site is now on port 3000. To update later, run `git pull` and `docker compose up -d --build`.

Without Docker, install Node 20 or newer and run `npm start`. There are no packages to install.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port the site listens on |
| `PUBLIC_URL` | empty | Your address, such as `https://showcases.example.com`. Needed for link previews on Discord and similar |
| `TRUST_PROXY` | `0` | Set to `1` behind your own reverse proxy, so downloads are counted per visitor |
| `DATA_DIR` | `data` | Where download counts are kept (set for you in Docker) |
| `DESIGNS_DIR` | `designs` | Where the designs are |

### HTTPS

Put a reverse proxy in front. With Caddy this is the whole config:

```
showcases.example.com {
    reverse_proxy localhost:3000
}
```

Then set `TRUST_PROXY=1`. Sharing links with the copy button works best over HTTPS.

## How it works

* `designs/` holds one folder per design: `design.json`, the panel GIFs without any text, and two gallery images.
* The browser draws the text on every frame and builds the ZIP. The server never sees what people type.
* The base GIFs use at most 216 colours, which leaves room for any text colour without touching the art.
* Workshop panels are saved twice: patched copies for Steam in `upload`, and clean ones in `originals`.

## Add a design

1. Render the loop as PNG frames **without** the name and tagline.
2. Copy a `design.json` from a similar design into `designs/<your-id>/` and edit it. The `id` must match the folder name.
3. Build the panels and gallery images:

   ```sh
   python3 tools/build_design.py designs/<your-id> path/to/frames
   npm run posters <your-id>
   npm run check
   ```

`npm run check` explains anything that is missing. Useful fields in `design.json`:

| Field | Meaning |
| --- | --- |
| `type` | `artwork`, `workshop`, `featured` or `screenshot` |
| `background` | `{"kind": "any", "note": "..."}`, or `"specific"` with a `name` and `url` for the Steam background it needs |
| `tags`, `colours`, `series` | These become filters by themselves |
| `price` | `0` is free |
| `credits` | At least the render artist. Shown on the page and in the ZIP |

## Paid designs

Payments are not built yet, but the groundwork is there. Give a design a `price` above 0 and it shows its price and a moving preview, while the server refuses to send the panels. When you add payments, check the purchase in `server/access.js`.

The preview image is public, so add a watermark to it if that matters to you. Also get permission from the render artist and the rights holder before you sell anything that uses their work, or use original characters.

## Tests

```sh
npm test
```

## Credits

Characters belong to their creators and publishers, and each design lists who made its render. Fonts are under the SIL Open Font License, see `public/fonts/LICENSES.md`. Not affiliated with Valve or Steam.
