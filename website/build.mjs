import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { locales } from "./content.mjs";
import { guides } from "./guides.mjs";
import { guideScreens, guideScreenshotPath, guideScreenshotSize } from "./guide-screens.mjs";
import { bytesPerKB, sizeText } from "../app/byte-size.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const output = resolve(process.argv[2] || join(root, "dist/website"));
const site = "https://ixiehao.github.io/Any2WebP/";
const repo = "https://github.com/ixiehao/Any2WebP";
// Tabler Icons Outline v3.49.0, MIT (see THIRD-PARTY-NOTICES.txt).
const star = "M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245";
const version = "0.3.0";
const asset = `Any2WebP-${version}-Mac-AppleSilicon-Notarized.dmg`;
const intelAsset = `Any2WebP-${version}-Mac-Intel-Notarized.dmg`;
const dmg = repo + "/releases/download/v" + version + "/" + asset;
const intelDmg = repo + "/releases/download/v" + version + "/" + intelAsset;
const windowsVersion = "0.2.32";
const windowsTag = "v" + windowsVersion + "-preview";
const windowsExe = repo + "/releases/download/" + windowsTag + "/Any2WebP-" + windowsVersion + "-windows-preview_x64-setup.exe";
const translations = Object.entries(locales);
const guideEntries = Object.entries(guides);
const pageUrl = (t, leaf = "") => site + t.route + leaf;
const pathPrefix = (t, leaf = "") => "../".repeat(Number(Boolean(t.route)) + Number(Boolean(leaf))) || "./";
const displayImage = (name, key, width) => "assets/display/" + name + "-" + key + "-" + width + ".webp";
const workspaceWidths = [800, 1440];
const tutorialWidths = [800, 1520];
const workspaceSizes = "(max-width: 640px) calc(100vw - 32px), (max-width: 744px) calc(100vw - 64px), " +
  "(max-width: 975px) 680px, (max-width: 1184px) calc(60.78vw - 64.43px), 656px";
const tutorialSizes = "(max-width: 640px) calc(100vw - 32px), (max-width: 824px) calc(100vw - 64px), 760px";
const siteIcon = "assets/display/site-icon.png";
const poster = "assets/display/hummingbird-poster.webp";
const playbackFrames = "assets/display/hummingbird-frames.webp";
const shareImage = key => "assets/social/any2webp-" + key + ".png";
const shareSize = { width: 1200, height: 630 };
const author = { "@type": "Person", name: "ixiehao", url: "https://github.com/ixiehao" };
const lastmod = (() => {
  try {
    return execFileSync("git", ["log", "-1", "--format=%cs"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
})();

function screenshotAttributes(name, key, widths, height, sizes, prefix) {
  const width = widths.at(-1);
  const src = prefix + displayImage(name, key, width);
  const srcset = widths.map(candidate => prefix + displayImage(name, key, candidate) + " " + candidate + "w").join(", ");
  return 'src="' + src + '" srcset="' + srcset + '" sizes="' + sizes + '" width="' + width + '" height="' + height + '"';
}
const versionedStyles = "style.css?v=8";
const demoFiles = {
  gif: "docs/assets/hummingbird-loop.gif",
  webp: "docs/assets/hummingbird-loop.webp",
};
const demoSizes = Object.fromEntries(await Promise.all(Object.entries(demoFiles).map(async ([ext, file]) =>
  [ext, (await stat(join(root, file))).size])));
const iconSource = await readFile(join(root, "app/index.html"), "utf8");
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const icon = name => {
  const symbol = iconSource.match(new RegExp('<symbol id="' + name + '"[^>]*>([\\s\\S]*?)</symbol>'));
  if (!symbol) throw new Error("Unknown Tabler icon: " + name);
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + symbol[1] + '</svg>';
};

function head(t, prefix, canonical, extra = "") {
  return [
    "<!doctype html>",
    '<html lang="' + t.lang + '">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <meta name="theme-color" content="#1d54d2">',
    "  <title>" + escape(t.title) + "</title>",
    '  <meta name="description" content="' + escape(t.description) + '">',
    '  <link rel="canonical" href="' + canonical + '">',
    '  <link rel="icon" href="' + prefix + siteIcon + '">',
    '  <link rel="stylesheet" href="' + prefix + versionedStyles + '">',
    extra,
    "</head>",
  ].join("\n");
}

function masthead(t, prefix, leaf = "") {
  const home = prefix + t.route;
  const links = [["features", t.features], ["formats", t.formats], ["guides", t.guidesHeading]];
  const sections = links.map(([id, label]) =>
    '<a href="' + (leaf ? home : "") + '#' + id + '">' + escape(label) + '</a>').join("");
  const languages = translations.map(([, target]) =>
    '<a lang="' + target.lang + '" hreflang="' + target.lang + '" href="' + prefix + target.route + leaf +
    (target === t ? '" aria-current="page"' : '"') + '>' + target.label + '</a>').join("");
  return '<header class="masthead container"><a class="brand" href="' + home +
    '"><img src="' + prefix + siteIcon + '" width="34" height="34" alt="">Any2WebP</a>' +
    '<div class="nav"><nav aria-label="' + escape(t.features + " / " + t.formats) + '">' + sections +
    '</nav><nav class="languages" aria-label="' + escape(t.languageMenu) +
    '">' + languages + '</nav></div></header>';
}

function footer(t) {
  return '<footer class="container footer"><p class="star-ask"><a href="' + repo +
    '"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + star + '"/></svg><span>' +
    escape(t.starAsk) + '</span></a></p><span>Any2WebP · ' + escape(t.free) +
    '</span><div><a href="' + repo + '">GitHub</a><a href="' + repo + '/issues/new/choose">' +
    escape(t.support) + '</a><a href="' + site + 'THIRD-PARTY-NOTICES.txt">' + escape(t.thirdPartyNotices) +
    '</a><a href="' + site + 'ONLINE-CONVERTER-NOTICES.txt">' + escape(t.onlineNotices) + '</a><a href="' + site + 'RUST-STANDARD-LIBRARY-COPYRIGHT.html">Rust</a></div></footer>';
}

function publicHead(key, t, copy, leaf = "", structuredData = "") {
  const url = pageUrl(t, leaf);
  const image = site + shareImage(key);
  const alternates = translations.map(([, target]) =>
    '  <link rel="alternate" hreflang="' + target.lang + '" href="' + pageUrl(target, leaf) + '">');
  return head({ ...copy, lang: t.lang }, pathPrefix(t, leaf), url, [
    ...alternates,
    '  <link rel="alternate" hreflang="x-default" href="' + site + leaf + '">',
    '  <link rel="alternate" type="text/markdown" href="' + url + 'index.md">',
    '  <link rel="describedby" type="text/plain" href="' + site + 'llms.txt">',
    '  <meta property="og:type" content="website">',
    '  <meta property="og:site_name" content="Any2WebP">',
    '  <meta property="og:locale" content="' + t.socialLocale + '">',
    '  <meta property="og:title" content="' + escape(copy.title) + '">',
    '  <meta property="og:description" content="' + escape(copy.description) + '">',
    '  <meta property="og:url" content="' + url + '">',
    '  <meta property="og:image" content="' + image + '">',
    '  <meta property="og:image:type" content="image/png">',
    '  <meta property="og:image:width" content="' + shareSize.width + '">',
    '  <meta property="og:image:height" content="' + shareSize.height + '">',
    '  <meta property="og:image:alt" content="' + escape(t.shareAlt) + '">',
    '  <meta name="twitter:card" content="summary_large_image">',
    '  <meta name="twitter:title" content="' + escape(copy.title) + '">',
    '  <meta name="twitter:description" content="' + escape(copy.description) + '">',
    '  <meta name="twitter:image" content="' + image + '">',
    '  <meta name="twitter:image:alt" content="' + escape(t.shareAlt) + '">',
    structuredData,
  ].filter(Boolean).join("\n"));
}

const jsonLd = data => '  <script type="application/ld+json">' +
  JSON.stringify(data).replaceAll("<", "\\u003c") + '</script>';

function softwareMetadata(key, t) {
  return jsonLd({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Any2WebP",
    url: pageUrl(t),
    inLanguage: t.lang,
    description: t.heroDescription,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "macOS 13.0+",
    processorRequirements: "Apple Silicon or Intel",
    softwareVersion: version,
    isAccessibleForFree: true,
    sameAs: [repo],
    author,
    downloadUrl: dmg,
    screenshot: site + displayImage("workspace", key, workspaceWidths.at(-1)),
    license: repo + "/blob/main/LICENSE",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", url: dmg },
    featureList: t.cards.map(([, title]) => title),
  });
}

function siteMetadata(t) {
  return jsonLd({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Any2WebP",
    url: pageUrl(t),
    inLanguage: t.lang,
    publisher: author,
  });
}

function guideMetadata(t, slug, guide) {
  const url = pageUrl(t, slug + "/");
  const breadcrumb = jsonLd({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Any2WebP", item: pageUrl(t) },
      { "@type": "ListItem", position: 2, name: guide.title, item: url },
    ],
  });
  const howTo = jsonLd({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: guide.title,
    description: guide.description,
    inLanguage: t.lang,
    step: guide.steps.map((text, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      text,
    })),
  });
  return [breadcrumb, howTo].join("\n");
}

function downloadButton(t) {
  return '<a class="button" href="' + dmg + '">' + escape(t.download) + '</a>';
}

function intelDownloadButton(t, secondary = false) {
  return '<a class="button' + (secondary ? " button-secondary" : "") + '" href="' + intelDmg + '">' +
    escape(t.downloadIntel) + '</a>';
}

function windowsDownload(t, secondary = false) {
  return '<a class="button' + (secondary ? " button-secondary" : "") + '" href="' + windowsExe + '">' +
    escape(t.windows.download) + '</a>';
}

function onlineConverter(t) {
  const messages = escape(JSON.stringify(t.online));
  return '  <section class="container section online-converter" id="online" aria-labelledby="online-title" data-messages="' + messages + '">' +
    '<div class="online-panel"><div class="online-intro"><h2 id="online-title">' + escape(t.online.title) + '</h2>' +
    '<p id="online-scope">' + escape(t.online.scope) + '</p><p>' + escape(t.online.fullFeatures) + '</p>' +
    '<a class="text-action" href="' + dmg + '">' + escape(t.download) + '</a></div>' +
    '<div class="online-tools"><p id="online-help">' + escape(t.online.help) + '</p>' +
    '<div class="online-actions"><button class="button online-pick" type="button" aria-describedby="online-scope online-help" disabled>' +
    escape(t.online.pick) + '</button><input type="file" accept="image/jpeg,image/png,image/gif,.jpg,.jpeg,.png,.gif" hidden>' +
    '<a class="online-download" hidden download>' + escape(t.online.download) + '</a></div>' +
    '<p class="online-status" role="status"></p></div></div></section>';
}

function page(key, t) {
  const prefix = pathPrefix(t);
  const featureCards = t.cards.map(([name, title, text]) =>
    '<article class="feature"><div class="feature-icon">' + icon(name) + '</div><h3>' + escape(title) +
    '</h3><p>' + escape(text) + '</p></article>').join("\n");
  const signedDecimal = new Intl.NumberFormat(t.lang, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero",
  });
  const signedPercent = new Intl.NumberFormat(t.lang, {
    style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero",
  });
  const delta = demoSizes.webp - demoSizes.gif;
  const difference = t.demoDifference(signedDecimal.format(delta / bytesPerKB) + " KB", signedPercent.format(delta / demoSizes.gif));
  const sample = (label, ext) => {
    const assetPath = prefix + "assets/hummingbird-loop." + ext;
    const bytes = demoSizes[ext];
    return '<figure><div class="demo-image" role="img" aria-label="' + escape(t.demoAlt) + '"><img src="' + prefix +
      poster + '" width="320" height="224" loading="lazy" decoding="async" alt="">' +
      '<canvas width="320" height="224" aria-hidden="true" hidden></canvas></div><figcaption><a href="' +
      assetPath + '">' + label + '</a><span title="' +
      escape(new Intl.NumberFormat(t.lang).format(bytes) + " " + t.demoByteUnit) + '">' +
      escape(sizeText(bytes)) + '</span></figcaption></figure>';
  };
  const stillRows = t.stillRows.map(([label, type, use]) =>
    '<div class="still-row"><dt>' + label + '</dt><dd><b>' + escape(type) + '</b><span>' + escape(use) + '</span></dd></div>').join("\n");
  const cta = downloadButton(t);
  const guideCards = guideEntries.map(([slug, guide]) =>
    '<article class="feature"><h3><a href="' + slug + '/">' + escape(guide[key].title) +
    '</a></h3><p>' + escape(guide[key].description) + '</p></article>').join("\n");

  return publicHead(key, t, t, "", [softwareMetadata(key, t), siteMetadata(t)].join("\n")) + "\n" + [
    "<body>",
    '<a class="skip" href="#main">' + escape(t.skip) + '</a>',
    masthead(t, prefix),
    '<main id="main">',
    '  <section class="hero" aria-labelledby="title"><div class="hero-inner container">',
    '    <div class="hero-copy"><h1 id="title">' + escape(t.heroLead) + ' <span>' + escape(t.heroAccent) + '</span></h1>',
    '      <p>' + escape(t.heroDescription) + '</p>',
    '      <div class="actions">' + cta + intelDownloadButton(t, true) + windowsDownload(t, true) +
'<a class="text-action" href="#online">' + escape(t.online.shortTitle) + '</a></div>',
    '      <div class="requirements">' + escape(t.requirement) + '</div>',
    '    </div>',
    '    <figure class="hero-image"><img ' + screenshotAttributes("workspace", key, workspaceWidths, 900, workspaceSizes, prefix) +
    ' fetchpriority="high" alt="' + escape(t.screenshotAlt) + '"><figcaption>' + escape(t.screenshotCaption) + '</figcaption></figure>',
    '  </div></section>',
    '  <section class="container section" id="features"><h2>' + escape(t.featureHeading) + '</h2><div class="feature-grid">' + featureCards + '</div></section>',
    onlineConverter(t),
    '  <section class="container section formats" id="formats"><h2>' + escape(t.formatHeading) + '</h2><div class="format-grid">',
    '    <article class="format-card"><h3>' + escape(t.moving) + '</h3><p>' + escape(t.formatDescription) + '</p>',
    '      <div class="sample-pair" data-frames="' + prefix + playbackFrames + '">' + sample("GIF", "gif") + sample("WebP", "webp") + '</div>',
    '      <p class="demo-note"><strong>' + escape(difference) + '</strong> ' + escape(t.demoNote) + '</p>',
    '      <button class="demo-play" type="button" data-play="' + escape(t.demoPlay) +
    '" data-pause="' + escape(t.demoPause) + '" data-resume="' + escape(t.demoResume) +
    '" data-loading="' + escape(t.demoLoading) + '" data-error="' + escape(t.demoError) +
    '" hidden>' + escape(t.demoPlay) + '</button><p class="demo-status" role="status"></p></article>',
    '    <article class="format-card"><h3>' + escape(t.still) + '</h3><dl>' + stillRows + '</dl><a class="small-link" href="https://developers.google.com/speed/webp">' +
    escape(t.formatSource) + '</a></article>',
    '  </div></section>',
    '  <section class="container section" id="guides"><h2>' + escape(t.guidesHeading) + '</h2><div class="guide-links">' + guideCards + '</div></section>',
    '  <section class="container section"><div class="install"><div><h2>' + escape(t.installHeading) + '</h2>',
    '    <p>' + escape(t.installIntro) + '</p><p class="requirements">' + escape(t.signingNote) + '</p></div>',
    '    <div class="install-actions">' + cta + intelDownloadButton(t, true) + '<div class="downloads"><a href="' + repo + '/releases/latest">' + escape(t.release) +
'</a><a href="' + dmg + '.sha256">' + escape(t.checksumApple) + '</a><a href="' + intelDmg + '.sha256">' + escape(t.checksumIntel) + '</a></div></div>',
    '  </div>',
    '    <article class="install" id="windows-preview"><div><h2>' + escape(t.windows.heading) + '</h2>',
    '      <p>' + escape(t.windows.features) + '</p><p class="requirements">' +
    escape("v" + windowsVersion + " · " + t.windows.requirements) + '</p>',
    '      <p class="requirements">' + escape(t.windows.installNote) + '</p></div>',
    '      <div class="install-actions">' + windowsDownload(t) + '<div class="downloads"><a href="' +
    repo + '/releases/tag/' + windowsTag + '">' + escape(t.release) + '</a><a href="' + windowsExe + '.sha256">' +
    escape(t.checksum) + '</a></div></div>',
    '    </article></section>',
    '</main>',
    footer(t),
    '<script type="module" src="' + prefix + 'demo.js?v=3"></script>',
    '<script type="module" src="' + prefix + 'online.js?v=1"></script>',
    "</body>",
    "</html>",
  ].join("\n");
}

function guidePage(key, t, slug, guide) {
  const leaf = slug + "/";
  const prefix = pathPrefix(t, leaf);
  const steps = guide.steps.map(step => '<li>' + escape(step) + '</li>').join("\n");
  const relatedSlug = guides[slug].related;
  const related = guides[relatedSlug][key];
  const tutorialHeight = Math.round(tutorialWidths.at(-1) * guideScreenshotSize.height / guideScreenshotSize.width);
  const figures = guideScreens[slug].map(scene => {
    const [alt, caption] = scene[key];
    const path = prefix + guideScreenshotPath(scene.id, key);
    const image = scene.id === "gif-export"
      ? screenshotAttributes("workspace", key, workspaceWidths, 900, tutorialSizes, prefix)
      : screenshotAttributes(scene.id, key, tutorialWidths, tutorialHeight, tutorialSizes, prefix);
    return '    <figure class="guide-shot"><a href="' + path + '"><img ' + image +
      ' loading="lazy" decoding="async" alt="' + escape(alt) +
      '"></a><figcaption>' + escape(caption) + '</figcaption></figure>';
  });
  return publicHead(key, t, { ...guide, title: guide.title + " | Any2WebP" }, leaf, guideMetadata(t, slug, guide)) + "\n" + [
    "<body>",
    '<a class="skip" href="#main">' + escape(t.skip) + '</a>',
    masthead(t, prefix, leaf),
    '<main class="container guide" id="main">',
    '  <article>',
    '    <h1>' + escape(guide.title) + '</h1>',
    '    <p class="guide-intro">' + escape(guide.description) + '</p>',
    '    <div class="actions">' + downloadButton(t) + '</div>',
    '    <p class="requirements">' + escape(t.requirement) + '</p>',
    '    <h2>' + escape(t.stepsHeading) + '</h2><ol>' + steps + '</ol>',
    ...figures,
    '    <h2>' + escape(guide.detailHeading) + '</h2><p>' + escape(guide.detail) + '</p>',
    '    <ul class="guide-related"><li><a href="../#formats">' + escape(t.comparison) + '</a></li>' +
    '<li><a href="../' + relatedSlug + '/">' + escape(related.title) + '</a></li></ul>',
    '  </article>',
    '</main>',
    footer(t),
    '</body>',
    '</html>',
  ].join("\n");
}

function downloadPage(t) {
  const prefix = t.route ? "../../" : "../";
  return head(t, prefix, site + t.route,
    '  <meta name="robots" content="noindex">\n  <meta http-equiv="refresh" content="0;url=' + dmg + '">') +
    '\n<body><main class="download-page container"><a class="brand" href="../">Any2WebP</a>' +
    '<h1>' + escape(t.downloadReady) + '</h1><a class="button" href="' + dmg + '">' + escape(t.retry) +
    '</a><p class="requirements">' + escape(t.signingNote) + '</p></main></body></html>\n';
}

function markdownHome(key, t) {
  const url = pageUrl(t);
  return [
    "# " + t.title, "", "> " + t.description, "", "<" + url + ">", "",
    "## " + t.featureHeading, "",
    ...t.cards.flatMap(([, title, text]) => ["### " + title, "", text, ""]),
    "## " + t.formatHeading, "", t.formatDescription, "",
    ...t.stillRows.map(([label, type, use]) => "- **" + label + "** — " + type + ". " + use),
    "", "## " + t.guidesHeading, "",
    ...guideEntries.map(([slug, guide]) =>
      "- [" + guide[key].title + "](" + pageUrl(t, slug + "/") + "index.md): " + guide[key].description),
    "", "## " + t.installHeading, "", t.installIntro, "", t.requirement, "", t.signingNote, "",
    "- macOS Apple Silicon: [" + asset + "](" + dmg + ")",
    "- macOS Intel: [" + intelAsset + "](" + intelDmg + ")",
    "- Windows x64 preview: [" + "Any2WebP-" + windowsVersion + "-windows-preview_x64-setup.exe" + "](" + windowsExe + ")",
    "- [Release notes](" + repo + "/releases/latest)", "",
    "## Online converter", "", t.online.scope, "", t.online.fullFeatures, "",
    "## Source", "", "- Repository: " + repo, "- License (MIT): " + repo + "/blob/main/LICENSE", "",
  ].join("\n");
}

function markdownGuide(key, t, slug, guide) {
  const url = pageUrl(t, slug + "/");
  const relatedSlug = guides[slug].related;
  const related = guides[relatedSlug][key];
  return [
    "# " + guide.title, "", "> " + guide.description, "", "<" + url + ">", "",
    "## " + t.stepsHeading, "",
    ...guide.steps.map((step, index) => (index + 1) + ". " + step), "",
    "## " + guide.detailHeading, "", guide.detail, "",
    "- [" + related.title + "](" + pageUrl(t, relatedSlug + "/") + "index.md)",
    "- [" + t.title + "](" + pageUrl(t) + "index.md)", "",
    t.requirement, "",
  ].join("\n");
}

const assets = {
  "style.css": "website/style.css",
  "demo.js": "website/demo.js",
  "online.js": "website/online.js",
  "online-worker.js": "website/online-worker.js",
  "byte-size.js": "app/byte-size.js",
  "online-converter.wasm": "website/converter/target/wasm32-unknown-unknown/release/any2webp_online.wasm",
  "ONLINE-CONVERTER-NOTICES.txt": "website/converter/target/ONLINE-CONVERTER-NOTICES.txt",
  "RUST-STANDARD-LIBRARY-COPYRIGHT.html": "website/converter/target/RUST-STANDARD-LIBRARY-COPYRIGHT.html",
  "assets/icon.png": "app/icon.png",
  "assets/hummingbird-poster.png": "website/assets/hummingbird-poster.png",
  "assets/hummingbird-frames.webp": "website/assets/hummingbird-frames.webp",
  "assets/hummingbird-loop.gif": demoFiles.gif,
  "assets/hummingbird-loop.webp": demoFiles.webp,
  "assets/workspace-en.png": "docs/assets/any2webp-en.png",
  "assets/workspace-zh.png": "docs/assets/any2webp-zh-CN.png",
  "assets/workspace-ja.png": "docs/assets/any2webp-ja.png",
  "THIRD-PARTY-NOTICES.txt": "docs/THIRD-PARTY-NOTICES.txt",
  "libwebp-PATENTS.txt": "docs/licenses/libwebp-PATENTS.txt",
  "LICENSE": "LICENSE",
};
for (const path of [siteIcon, poster, playbackFrames]) assets[path] = "website/" + path;
for (const [key] of translations) {
  const share = shareImage(key);
  assets[share] = "website/" + share;
  for (const width of workspaceWidths) {
    const path = displayImage("workspace", key, width);
    assets[path] = "website/" + path;
  }
}
for (const scenes of Object.values(guideScreens)) {
  for (const scene of scenes) {
    for (const [key] of translations) {
      const path = guideScreenshotPath(scene.id, key);
      assets[path] = "website/" + path;
      if (scene.id === "gif-export") continue;
      for (const width of tutorialWidths) {
        const display = displayImage(scene.id, key, width);
        assets[display] = "website/" + display;
      }
    }
  }
}
await Promise.all(["display", "social", "tutorials"].map(folder =>
  mkdir(join(output, "assets", folder), { recursive: true })));
await Promise.all(Object.entries(assets).map(([destination, source]) =>
  copyFile(join(root, source), join(output, destination))));
for (const [key, t] of translations) {
  await mkdir(join(output, t.route, "download"), { recursive: true });
  await writeFile(join(output, t.route, "index.html"), page(key, t) + "\n");
  await writeFile(join(output, t.route, "index.md"), markdownHome(key, t) + "\n");
  await writeFile(join(output, t.route, "download/index.html"), downloadPage(t));
  for (const [slug, guide] of guideEntries) {
    const path = join(output, t.route, slug);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, "index.html"), guidePage(key, t, slug, guide[key]) + "\n");
    await writeFile(join(path, "index.md"), markdownGuide(key, t, slug, guide[key]) + "\n");
  }
}
const indexedLeaves = ["", ...guideEntries.map(([slug]) => slug + "/")];
const sitemapAlternates = leaf => [
  ...translations.map(([, target]) =>
    '    <xhtml:link rel="alternate" hreflang="' + target.lang + '" href="' + pageUrl(target, leaf) + '" />'),
  '    <xhtml:link rel="alternate" hreflang="x-default" href="' + site + leaf + '" />',
].join("\n");
const urls = translations.flatMap(([, t]) => indexedLeaves.map(leaf =>
  "  <url>\n    <loc>" + pageUrl(t, leaf) + "</loc>\n" + sitemapAlternates(leaf) +
  "\n    <lastmod>" + lastmod + "</lastmod>\n  </url>")).join("\n");
await writeFile(join(output, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
  urls + "\n</urlset>\n");
const aiCrawlers = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot",
  "Claude-User", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"];
const robots = "# Public product pages: AI search and answer crawlers are explicitly welcome.\n"
  + "# The same agents are listed in the domain-root robots.txt: https://ixiehao.github.io/robots.txt\n"
  + "User-agent: *\nAllow: /\n\n"
  + aiCrawlers.map((bot) => `User-agent: ${bot}\nAllow: /\n\n`).join("")
  + "Sitemap: " + site + "sitemap.xml\n";
await writeFile(join(output, "robots.txt"), robots);
const llms = [
  "# Any2WebP",
  "",
  "> " + locales.en.heroDescription,
  "",
  "## Canonical pages",
  ...translations.map(([, t]) => "- [" + t.label + "](" + pageUrl(t) + "index.md)"),
  "",
  "## Conversion guides",
  ...translations.flatMap(([key, t]) => guideEntries.map(([slug, guide]) =>
    "- [" + guide[key].title + "](" + pageUrl(t, slug + "/") + "index.md)")),
  "",
  "## Online WebP converter",
  "The homepage #online section converts one JPG, static PNG, or GIF up to 16 MB to WebP inside the browser with WebAssembly. Files stay in the browser and are not uploaded. Batch conversion, target-size compression, video to WebP or GIF, and frame editing require the desktop app.",
  "",
  "## Authoritative sources",
  "- Repository: " + repo,
  "- README: " + repo + "/blob/main/README.md",
  "- License (MIT): " + repo + "/blob/main/LICENSE",
  "- Latest release: " + repo + "/releases/latest",
  "",
].join("\n");
await writeFile(join(output, "llms.txt"), llms);
await writeFile(join(output, ".nojekyll"), "");
console.log("Built " + translations.length + " language pages in " + output);
