# Launch PortDict's SEO changes

You can verify the domain and inspect the current homepage now. Wait until the
updated site is live before submitting its sitemap or requesting a recrawl of
the updated pages.

## 1. Verify portdict.com in Google Search Console

1. Sign in to [Google Search Console](https://search.google.com/search-console/)
   with the Google account you want to manage PortDict. If the property already
   exists and you can select it, go to URL Inspection.
2. Choose **Add property → Domain**, enter `portdict.com`, and copy the DNS TXT
   value Google gives you.
3. Open the `portdict.com` zone in [Cloudflare](https://dash.cloudflare.com/).
   Go to **DNS → Records → Add record**. Set **Type** to `TXT`, **Name** to
   `@`, **Content** to the exact `google-site-verification=…` value from
   Google, and **TTL** to **Auto**. Save it as a new record.
4. Return to Search Console and click **Verify**. If Google cannot find the
   record yet, give DNS time to propagate and retry. Keep the record in place
   after verification.
5. In **URL Inspection**, enter `https://portdict.com/`. Record the current
   indexing status and Google-selected canonical if shown. Inspect
   `https://portdict.com/pt/casa-noun` and
   `https://portdict.com/pt/beber-verb` for a baseline.

[Google ownership verification](https://support.google.com/webmasters/answer/9008080) ·
[Cloudflare DNS records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/) ·
[URL Inspection](https://support.google.com/webmasters/answer/9012289/)

## 2. Deploy and check production

1. Publish the reviewed code to the branch connected to the PortDict web
   service in [Render](https://dashboard.render.com/). Confirm the service's
   **Environment** has `SITE_URL=https://portdict.com`.
2. If Render auto-deploys from that branch, wait for the new commit to go live.
   If auto-deploy is off, select the reviewed commit from **Manual Deploy**.
   Check the live deploy's commit in the dashboard. This SEO change needs no
   database migration, seed, or dictionary re-import.
3. Run these from PowerShell after the deploy.

   ```powershell
   curl.exe -fsS https://portdict.com/robots.txt
   [xml]$sitemap = (Invoke-WebRequest -UseBasicParsing https://portdict.com/sitemap.xml).Content
   $sitemap.DocumentElement.LocalName
   $sitemap.SelectNodes("//*[local-name()='loc']") |
     Select-Object -First 8 -ExpandProperty InnerText
   ```

   The robots file should advertise `https://portdict.com/sitemap.xml`. The
   root sitemap should parse as an XML sitemap index. Open its first child and
   check that it lists the homepage, published guides, and canonical word
   entries on `https://portdict.com`. Open the homepage and confirm the
   dictionary heading and direct word links.

[Render deploy documentation](https://render.com/docs/deploys)

## 3. Submit the sitemap and request a recrawl

1. Select `portdict.com` in Search Console and open **Indexing → Sitemaps**.
   Submit `https://portdict.com/sitemap.xml`. Check for **Success** after
   Google processes it.
2. In **URL Inspection**, run **Test live URL** on the homepage. Check that
   Google can fetch the page and that the canonical uses
   `https://portdict.com/`. Click **Request indexing** for the homepage and
   optionally for a few representative word pages or the updated guides
   `/grammar/pronunciation` and `/grammar/brazilian-vs-european-portuguese`.
3. Use **Indexing → Pages** to see why important URLs are excluded. If Google
   selects the wrong canonical for a word page, compare its HTML canonical,
   the sitemap URL, and the destination of internal links. Search results
   such as `/search?q=como` are expected to be excluded.

A successful sitemap submission confirms Google can process the file. Use URL
Inspection to see whether a page is indexed and Performance to see whether it
appears for the terms you care about.

[Sitemaps report](https://support.google.com/webmasters/answer/7451001) ·
[Request a recrawl](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)

## 4. Measure visibility and share useful pages

- In **Performance → Search results**, start with the last 28 days. Use a
  **Page** filter for `https://portdict.com/`, then check **Queries** for
  `portuguese dictionary`, `portuguese english dictionary`, and related
  phrases. Track impressions and clicks as data arrives.
- Use the **Pages** and **Queries** tabs to see which entries and guides earn
  impressions. Look for translation and conjugation queries, such as
  `casa meaning in english` and `beber conjugation`, and pronunciation
  queries that match the guides.
- Share the specific resource with teachers or learner communities where it
  answers an existing need. The pronunciation comparison is a good candidate
  for a course resource list. Include a brief description of what students
  can listen to or look up.

[Search Console Performance report](https://support.google.com/webmasters/answer/17010961)
