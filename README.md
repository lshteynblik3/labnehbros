# labnehbros
## Editing recipes
Recipes live in `recipes.js`. After changing them, run `node build.js`: it writes the recipes into `eat.html` as plain HTML plus Recipe structured data, so Google and AI assistants (which often don't run JavaScript) can read them.

## Search and AI
- `what-is-labneh.html` is the Labneh 101 guide with an FAQ (FAQPage structured data).
- `llms.txt` is a plain-text summary of the brand for AI assistants.
- `robots.txt` explicitly welcomes search and AI crawlers.
- The `<key>.txt` file in the root is the IndexNow key used to tell Bing about updated pages.
