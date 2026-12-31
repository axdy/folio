# Folio

A static paper reader for [Andrew Maclellan’s website](https://andrewmaclellan.com/). This adaptation of Folio revision d4f04ca keeps the React interface and ranking rules. It needs no login or server database.

## Run locally

Use Node 24 and run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run feeds
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8000/. Rebuild after source changes.

## Maintain the reader

- Edit [feeds.json](feeds.json) to add a public RSS feed. Use a topic name from [lib/interests.ts](lib/interests.ts). Set default weights and search terms there. Existing browser profiles keep their own settings.
- The build runs on pushes to main, manually and daily at 07:27 UTC. It keeps up to 100 recent entries per topic from the previous dist branch, including on quiet days. To bootstrap a new copy, publish the locally built dist folder to a dist branch before enabling the workflow.
- The website copies the dist branch into /folio/ at deployment and on a daily schedule. No changes to the website are needed for routine feed updates.
- Ratings, hidden papers and bookmarks stay in localStorage on this browser and origin. Clearing site data removes them. The browser sends topic queries to OpenAlex and Crossref. The public RSS list and bundled summaries are shared by all readers.
