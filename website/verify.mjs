import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { guideScreens, guideScreenshotPath, guideScreenshotSize } from "./guide-screens.mjs";
import { version, dmg, intelDmg as expectedIntelDmg, windowsExe as expectedWindowsExe } from "./releases.mjs";

const output = resolve(process.argv[2] || "dist/website");
const read = file => readFile(resolve(output, file), "utf8");
const asset = path => readFile(resolve(output, path));
const publishedAsset = (path, page) => {
  const url = new URL(path, page).href;
  assert.ok(url.startsWith(site + "assets/"), url);
  return url.slice(site.length);
};

async function losslessWebp(path, width, height) {
  const data = await asset(path);
  assert.equal(data.toString("ascii", 8, 16), "WEBPVP8L", path);
  const dimensions = data.readUInt32LE(21);
  assert.equal((dimensions & 0x3fff) + 1, width, path);
  assert.equal(((dimensions >>> 14) & 0x3fff) + 1, height, path);
}

async function verifyScreenshot(tag, url, name, locale, variants, originalSize) {
  const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  const height = width => Math.round(width * originalSize.height / originalSize.width);
  const large = variants.at(-1);
  const path = width => "assets/display/" + name + "-" + locale + "-" + width + ".webp";
  assert.equal(publishedAsset(attrs.src, url), path(large));
  assert.equal(attrs.width, String(large));
  assert.equal(attrs.height, String(height(large)));
  assert.ok(attrs.sizes && attrs.alt);
  const candidates = attrs.srcset.split(", ");
  assert.equal(candidates.length, variants.length);
  for (const [i, candidate] of candidates.entries()) {
    const [src, descriptor] = candidate.split(" ");
    const width = variants[i];
    assert.equal(descriptor, width + "w");
    assert.equal(publishedAsset(src, url), path(width));
    await losslessWebp(path(width), width, height(width));
  }
  return attrs;
}
const site = "https://ixiehao.github.io/Any2WebP/";
const languages = [["en", ""], ["zh-CN", "zh/"], ["ja", "ja/"]];
const guides = {
  "gif-to-webp/": "compress-webp/",
  "compress-webp/": "gif-to-webp/",
  "video-to-webp-gif/": "images-to-webp-gif/",
  "images-to-webp-gif/": "video-to-webp-gif/",
};
const pages = ["", ...Object.keys(guides)];
const expectedUrls = languages.flatMap(([, route]) => pages.map(page => site + route + page));
const titles = new Set();
const descriptions = new Set();
const windowsDownloads = new Set();
const intelDownloads = new Set();
const workspaceSize = { width: 1440, height: 900 };

const wasm = await readFile(resolve(output, "online-converter.wasm"));
assert.equal(wasm.subarray(0, 8).toString("hex"), "0061736d01000000");
assert.match(await read("ONLINE-CONVERTER-NOTICES.txt"), /image-webp/);
assert.match(await read("libwebp-PATENTS.txt"), /patent/i);
assert.match(await read("RUST-STANDARD-LIBRARY-COPYRIGHT.html"), /Copyright notices for The Rust Standard Library/);

const sitemap = await read("sitemap.xml");
assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]).sort(), expectedUrls.sort());
assert.ok(sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
assert.equal([...sitemap.matchAll(/<xhtml:link rel="alternate"/g)].length,
  expectedUrls.length * (languages.length + 1), "sitemap must list every language alternate and x-default");
assert.equal([...sitemap.matchAll(/<url>/g)].length, expectedUrls.length);
const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(match => match[1]);
assert.equal(lastmods.length, expectedUrls.length);
for (const date of lastmods) assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
assert.equal(new Set(lastmods).size, 1, "sitemap lastmod must come from one verifiable build date");
assert.match(await read("robots.txt"), /Sitemap: https:\/\/ixiehao\.github\.io\/Any2WebP\/sitemap\.xml/);
const llms = await read("llms.txt");
assert.ok(llms.startsWith("# Any2WebP\n"));
for (const [, route] of languages) {
  for (const page of pages) assert.ok(llms.includes(site + route + page + "index.md"), site + route + page + "index.md");
}
assert.ok(llms.includes("https://github.com/ixiehao/Any2WebP/releases/latest"));

await losslessWebp("assets/display/hummingbird-poster.webp", 320, 224);
await losslessWebp("assets/display/hummingbird-frames.webp", 2560, 1792);
for (const [lang, route] of languages) {
  const locale = route.slice(0, -1) || "en";
  const social = "assets/social/any2webp-" + locale + ".png";
  const card = await asset(social);
  assert.equal(card.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(card.readUInt32BE(16), 1200);
  assert.equal(card.readUInt32BE(20), 630);
  const download = await read(route + "download/index.html");
  assert.match(download, /<meta name="robots" content="noindex">/);
  assert.match(download, /http-equiv="refresh" content="0;url=https:\/\/github.com\/ixiehao\/Any2WebP\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\//);

  assert.ok(download.includes('http-equiv="refresh" content="0;url=' + dmg + '"'), route + " download redirect");
  assert.ok(download.includes('href="' + dmg + '"'), route + " download fallback");
  for (const page of pages) {
    const path = route + page;
    const html = await read(path + "index.html");
    const url = site + path;
    assert.ok(html.includes(site + "ONLINE-CONVERTER-NOTICES.txt"));
    assert.ok(html.includes(site + "THIRD-PARTY-NOTICES.txt"));
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
    assert.ok(title && !titles.has(title), url + " must have a unique title");
    assert.ok(description && !descriptions.has(description), url + " must have a unique description");
    titles.add(title);
    descriptions.add(description);
    assert.ok(html.includes('<html lang="' + lang + '">'));
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
    assert.ok(html.includes('<meta property="og:url" content="' + url + '">'));
    assert.ok(html.includes('<meta property="og:image" content="' + site + social + '">'));
    assert.ok(html.includes('<meta name="twitter:image" content="' + site + social + '">'));
    assert.match(html, /<meta property="og:image:type" content="image\/png">/);
    assert.match(html, /<meta property="og:image:width" content="1200">/);
    assert.match(html, /<meta property="og:image:height" content="630">/);
    const imageAlt = html.match(/<meta property="og:image:alt" content="([^"]+)">/)?.[1];
    assert.ok(imageAlt && html.includes('<meta name="twitter:image:alt" content="' + imageAlt + '">'));
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(html, /<meta name="theme-color" content="#1d54d2">/);
    const ogTitle = html.match(/<meta property="og:title" content="([^"]+)">/)?.[1];
    const ogDescription = html.match(/<meta property="og:description" content="([^"]+)">/)?.[1];
    assert.ok(ogTitle && ogDescription);
    assert.ok(html.includes('<meta name="twitter:title" content="' + ogTitle + '">'));
    assert.ok(html.includes('<meta name="twitter:description" content="' + ogDescription + '">'));
    assert.doesNotMatch(html, /<meta name="robots" content="noindex">/);
    assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1);
    assert.ok(html.includes('<link rel="alternate" hreflang="x-default" href="' + site + page + '">'));
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="' + url + 'index.md">'));
    assert.ok(html.includes('<link rel="describedby" type="text/plain" href="' + site + 'llms.txt">'));
    const markdown = await read(path + "index.md");
    assert.ok(markdown.startsWith("# ") && markdown.includes("<" + url + ">"));
    for (const [targetLang, targetRoute] of languages) {
      const target = site + targetRoute + page;
      assert.ok(html.includes('<link rel="alternate" hreflang="' + targetLang + '" href="' + target + '">'));
      const visible = html.match(new RegExp('<a lang="' + targetLang + '" hreflang="' + targetLang + '" href="([^"]+)"'));
      assert.equal(new URL(visible[1], url).href, target);
    }

    if (page) {
      assert.equal([...html.matchAll(/<ol>[\s\S]*?<\/ol>/g)].length, 1);
      assert.ok(html.includes('href="../#formats"'));
      assert.ok(html.includes('href="../' + guides[page] + '"'));
      assert.doesNotMatch(html, /<script(?![^>]*type="application\/ld\+json")\b/);
      const guideSchemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
        .map(match => JSON.parse(match[1]));
      assert.equal(guideSchemas.length, 2);
      assert.equal(guideSchemas[0]["@type"], "BreadcrumbList");
      assert.equal(guideSchemas[0].itemListElement.at(-1).item, url);
      assert.equal(guideSchemas[1]["@type"], "HowTo");
      assert.equal(guideSchemas[1].inLanguage, lang);
      const visibleSteps = [...html.match(/<ol>([\s\S]*?)<\/ol>/)[1].matchAll(/<li>([^<]+)<\/li>/g)]
        .map(match => match[1]);
      assert.deepEqual(guideSchemas[1].step.map(step => step.text), visibleSteps);
      const shots = guideScreens[page.slice(0, -1)];
      const images = [...html.matchAll(/<figure class="guide-shot"><a href="([^"]+)">(<img [^>]+>)<\/a><figcaption>([^<]+)<\/figcaption><\/figure>/g)];
      assert.equal(images.length, shots.length);
      for (const [index, [, link, img]] of images.entries()) {
        const { id } = shots[index];
        const path = guideScreenshotPath(id, locale);
        assert.equal(publishedAsset(link, url), path);
        assert.equal((await asset(path)).toString("ascii", 8, 12), "WEBP");
        const attrs = id === "gif-export"
          ? await verifyScreenshot(img, url, "workspace", locale, [800, 1440], workspaceSize)
          : await verifyScreenshot(img, url, id, locale, [800, 1520], guideScreenshotSize);
        assert.equal(attrs.loading, "lazy");
        assert.equal(attrs.decoding, "async");
      }
    } else {
      const hero = html.match(/<section class="hero"[^>]*>([\s\S]*?)<\/section>/)?.[1];
      const online = html.match(/<section class="container section online-converter" id="online"[^>]*>([\s\S]*?)<\/section>/)?.[1];
      assert.ok(hero?.includes('href="#online"'));
      const heroImage = hero.match(/<img [^>]+>/)?.[0];
      assert.ok(heroImage, url + " must have a hero screenshot");
      const attrs = await verifyScreenshot(heroImage, url, "workspace", locale, [800, 1440], workspaceSize);
      assert.equal(attrs.fetchpriority, "high");
      assert.notEqual(attrs.loading, "lazy");
      assert.equal([...html.matchAll(/fetchpriority="high"/g)].length, 1);
      assert.match(html, /class="sample-pair" data-frames="[^"]*assets\/display\/hummingbird-frames\.webp"/);
      assert.equal([...html.matchAll(/<img [^>]*hummingbird-poster\.webp" width="320" height="224" loading="lazy" decoding="async"/g)].length, 2);
      for (const ext of ["gif", "webp"]) assert.ok(html.includes('assets/hummingbird-loop.' + ext + '"'));

      assert.ok(!hero.includes('type="file"'));
      const windowsAsset = hero.match(/href="(https:\/\/github\.com\/ixiehao\/Any2WebP\/releases\/download\/v([0-9]+\.[0-9]+\.[0-9]+)-preview\/Any2WebP-\2-windows-preview_x64-setup\.exe)"/);
      assert.ok(windowsAsset, url + " links to the Windows x64 preview installer");
      const [, windowsExe, windowsVersion] = windowsAsset;
      assert.equal(windowsExe, expectedWindowsExe);
      windowsDownloads.add(windowsExe);
      const windowsDetails = html.match(/<article class="install" id="windows-preview">([\s\S]*?)<\/article>/)?.[1];
      assert.ok(windowsDetails?.includes('href="' + windowsExe + '"'));
      assert.ok(windowsDetails.includes('href="' + windowsExe + '.sha256"'));
      assert.ok(windowsDetails.includes('href="https://github.com/ixiehao/Any2WebP/releases/tag/v' + windowsVersion + '-preview"'));
      assert.ok(windowsDetails.includes("Windows 10 22H2") && windowsDetails.includes("Windows 11 21H2"));
      assert.ok(html.indexOf('id="features"') < html.indexOf('id="online"'));
      assert.match(online ?? "", /<p id="online-scope">[^<]+<\/p>/);
      assert.match(online, /aria-describedby="online-scope online-help"/);
      assert.match(html, /<script type="module" src="[^"]*online\.js\?v=1">/);
      const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
        .map(match => JSON.parse(match[1]));
      assert.equal(schemas.length, 2);
      assert.equal(schemas[1]["@type"], "WebSite");
      assert.equal(schemas[1].url, url);
      assert.equal(schemas[1].publisher.name, "ixiehao");
      const data = schemas[0];
      assert.equal(data["@type"], "SoftwareApplication");
      assert.equal(data.url, url);
      assert.equal(data.inLanguage, lang);
      assert.equal(data.screenshot, new URL(attrs.src, url).href);
      assert.equal(data.offers.price, "0");
      assert.equal(data.isAccessibleForFree, true);
      assert.deepEqual(data.sameAs, ["https://github.com/ixiehao/Any2WebP"]);
      assert.equal(data.author.name, "ixiehao");
      assert.ok(hero.includes('<a class="button" href="' + data.downloadUrl + '"'));
      assert.ok(online.includes('href="' + data.downloadUrl + '"'));
      const intelAsset = hero.match(/href="(https:\/\/github\.com\/ixiehao\/Any2WebP\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/Any2WebP-([0-9]+\.[0-9]+\.[0-9]+)-Mac-Intel-Notarized\.dmg)"/);
      assert.ok(intelAsset, url + " links to the Intel installer");
      const [, intelDmg, intelVersion] = intelAsset;
      assert.equal(intelDmg, expectedIntelDmg);
      assert.equal(data.softwareVersion, version);
      assert.equal(data.downloadUrl, dmg);
      for (const installer of [dmg, intelDmg, windowsExe]) {
        assert.ok(markdown.includes("](" + installer + ")"), url + " Markdown download link");
      }
      intelDownloads.add(intelDmg);
      const macDetails = html.match(/<div class="install"><div>[\s\S]*?<\/div><\/div>/)?.[0];
      assert.ok(macDetails?.includes('href="' + intelDmg + '"'));
      assert.ok(macDetails.includes('href="' + intelDmg + '.sha256"'));
      assert.ok(macDetails.includes('href="' + data.downloadUrl + '.sha256"'));
      assert.equal(intelVersion, data.softwareVersion);
      assert.ok(data.downloadUrl.endsWith(`/v${intelVersion}/Any2WebP-${intelVersion}-Mac-AppleSilicon-Notarized.dmg`));
      assert.ok(intelDmg.endsWith(`/v${intelVersion}/Any2WebP-${intelVersion}-Mac-Intel-Notarized.dmg`));
      const hrefs = [...html.matchAll(/<h3><a href="([^"]+)"/g)].map(match => new URL(match[1], url).href);
      for (const guide of pages.slice(1)) assert.ok(hrefs.includes(url + guide));
    }
  }
}
assert.equal(windowsDownloads.size, 1, "all languages link to the same Windows installer");
assert.equal(intelDownloads.size, 1, "all languages link to the same Intel installer");
console.log("Verified " + expectedUrls.length + " indexable pages, reciprocal language links, and Mac and Windows download links.");
