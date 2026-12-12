import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { minifyCss } from "@lekoala/web-utils/css";
import { bundleCss } from "@lekoala/web-utils/css/bundle";

test("minification keeps token boundaries, CSS escapes, and opaque values", () => {
  const css = String.raw`
    .card /**/ .child {
      width: calc(3px + 2px);
      height: 1/* separator */px;
      animation-name: \66/* separator */ oo;
      content: "a  /* b */\"";
      background: url(data:image/svg+xml,/*literal*/);
      mask: URL(
        icons/a\)b.svg
      );
      --empty:    ;
      --value: 1/**/px   var(--other, ) { x  y };
      \2d -escaped:  a  b   ;
    }
  `;
  const minified = minifyCss(css);
  assert.ok(minified.startsWith(".card .child{width: calc(3px + 2px);"));
  assert.ok(minified.includes("height: 1/**/px;"));
  assert.ok(minified.includes(String.raw`animation-name: \66/**/ oo;`));
  assert.ok(minified.includes(String.raw`content: "a  /* b */\"";`));
  assert.ok(minified.includes("url(data:image/svg+xml,/*literal*/)"));
  assert.ok(
    minified.includes(String.raw`URL(
        icons/a\)b.svg
      )`),
  );
  assert.ok(minified.includes("--empty:    ;--value: 1/**/px   var(--other, ) { x  y };"));
  assert.ok(minified.includes(String.raw`\2d -escaped:  a  b   ;`));
  assert.equal(minifyCss(minified), minified);
});

test("minification preserves encoding declarations, license comments, and authored fallbacks", () => {
  const css = `\uFEFF@charset "UTF-8";\n/*! license */
    @media (min-width: 20rem) {
      .a {
        margin-inline: 1rem;
        color: red;
        color: light-dark(red, blue);
        &:hover { color: oklch(70% 0.1 40); }
      }
    }`;
  const minified = minifyCss(css);
  assert.ok(minified.startsWith('\uFEFF@charset "UTF-8"; /*! license */'));
  assert.ok(minified.includes("@media (min-width: 20rem){"));
  assert.ok(minified.includes("margin-inline: 1rem;color: red;color: light-dark(red, blue);"));
  assert.ok(minified.includes("&:hover{color: oklch(70% 0.1 40);}"));
  assert.equal(minifyCss('/* lead */ @charset  "UTF-8";'), '/* lead */ @charset  "UTF-8";');
  assert.equal(minifyCss('.a { content: "broken\n"; }'), '.a { content: "broken\n"; }');
});

test("minification keeps a descendant combinator after a hex escape and comment", () => {
  const cases = [
    [String.raw`.\61/**/ :hover`, String.raw`.\61/**/ :hover`],
    [String.raw`.\61/*! license */ :hover`, String.raw`.\61/*! license */ :hover`],
    [String.raw`.\61/**/ /*! license */:hover`, String.raw`.\61/**/ /*! license */:hover`],
    [String.raw`.\61/**/:hover`, String.raw`.\61:hover`],
  ];
  for (const [source, expected] of cases) {
    const minified = minifyCss(`${source} { color: red; }`);
    assert.equal(minified, `${expected}{color: red;}`);
    assert.equal(minifyCss(minified), minified);
  }
});

test("class names beginning with two hyphens still allow minification", () => {
  const css = `/* remove */ .--top:hover {
    & .--nested:hover { color: red; }
    --value:  a  b   ;
  }
  .next { color: blue; }`;
  assert.equal(
    minifyCss(css),
    ".--top:hover{& .--nested:hover{color: red;}--value:  a  b   ;}.next{color: blue;}",
  );
});

async function fixture(t, files) {
  const root = await mkdtemp(join(tmpdir(), "web-utils-css-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  for (const [file, contents] of Object.entries(files)) {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents);
  }
  return root;
}

test("bundling resolves multiline imports, package exports and cascade layers in source order", async (t) => {
  const root = await fixture(t, {
    "src/entry.css": `\uFEFF@charset "UTF-8";
/* This is documentation.
@import "missing.css";
*/
@layer base, ui;
@IMPORT /* import comment */
  URL("./parts/decorated.css") layer(ui.buttons); /* keep in raw output */
@import "example/theme";
@import "plain.css" layer;
@import "plain.css" layer; .after { content: '@import "fake.css";'; }`,
    "src/parts/decorated.css": '\uFEFF@charset "utf-8";\n<!-- .nested { color: red; } -->',
    "src/plain.css": ".repeat { color: blue; }",
    "node_modules/example/package.json": JSON.stringify({ exports: { "./theme": "./theme.css" } }),
    "node_modules/example/theme.css": ".package { color: green; }",
  });
  const entry = join(root, "src/entry.css");
  const raw = await bundleCss(entry);
  assert.ok(raw.startsWith('\uFEFF@charset "UTF-8";'));
  assert.match(raw, /@layer base, ui;[\s\S]*@layer ui\.buttons \{\s*\.nested[\s\S]*\.package/);
  assert.ok(raw.includes("keep in raw output"));
  assert.equal(raw.match(/@layer \{/g)?.length, 2);
  assert.equal(raw.match(/\.repeat/g)?.length, 2);
  assert.ok(!raw.includes("<!--"));
  const min = await bundleCss(entry, { minify: true });
  assert.equal(min, minifyCss(raw));
  assert.ok(!min.includes("missing.css"));
  assert.ok(min.includes(`content: '@import "fake.css";'`));
});

test("bundling rebases URLs against the bundle directory and preserves CSS text", async (t) => {
  const root = await fixture(t, {
    "src/entry.css": '@import "my%20assets/part.css";\n.hero { background: url(img/hero.svg); }',
    "src/my assets/part.css": String.raw`
/* url(comment.png) */
.icons {
  content: "url(string.png)";
  background: u\72l(
    icon\).svg?q=1#symbol
  );
  mask: URL('shape.svg' /* keep */);
  --other: url(#local), url(/public.svg), url(https://example.test/a.svg);
  --data: url(data:text/plain,/*raw*/);
  --text: myurl(other.png);
  list-style-image: url(?version);
}`,
  });
  const entry = join(root, "src/entry.css");
  const raw = await bundleCss(entry, { outDir: join(root, "dist") });
  assert.ok(
    raw.includes(String.raw`u\72l(
    "../src/my%20assets/icon).svg?q=1#symbol"
  )`),
  );
  assert.ok(raw.includes("URL('../src/my%20assets/shape.svg' /* keep */)"));
  assert.ok(raw.includes('url("../src/my%20assets/part.css?version")'));
  assert.ok(raw.includes('url("../src/img/hero.svg")'));
  for (const unchanged of [
    "url(comment.png)",
    "url(string.png)",
    "url(#local)",
    "url(/public.svg)",
    "url(https://example.test/a.svg)",
    "url(data:text/plain,/*raw*/)",
    "myurl(other.png)",
  ]) {
    assert.ok(raw.includes(unchanged));
  }
  assert.ok((await bundleCss(entry)).includes('url("my%20assets/part.css?version")'));
});

test("bundling rejects relative custom property URLs when merging or moving stylesheets", async (t) => {
  const definition = String.raw`@media all { :root { \2d -image/**/: image-set(url("pixel.svg") 1x) } }`;
  const root = await fixture(t, {
    "entry.css": '@import "vars/theme.css";\n@import "use/rules.css";',
    "vars/theme.css": definition,
    "use/rules.css": ".probe { background-image: var(--image); }",
    "query.css": ":root { --image: url(?version); }",
    "image-set.css": ':root { --image: image-set("pixel.svg" 1x); }',
  });
  const source = join(root, "vars/theme.css");
  assert.equal(await bundleCss(source), definition);
  const error =
    /Relative CSS url\(\) in custom property --image cannot be bundled in .*theme\.css: pixel\.svg/;
  await assert.rejects(bundleCss(join(root, "entry.css")), error);
  await assert.rejects(bundleCss(source, { outDir: join(root, "dist") }), error);
  await assert.rejects(bundleCss(join(root, "query.css")), /custom property --image.*\?version/);
  await assert.rejects(
    bundleCss(join(root, "image-set.css"), { outDir: join(root, "dist") }),
    /Relative CSS image-set\(\) URL in custom property --image/,
  );
});

test("bundling rebases image-set strings and preserves namespace names and MIME types", async (t) => {
  const css = `@namespace svg url("namespaces/x");
svg|circle {
  background-image: IMAGE-SET("small.png" 1x, 'img@2x.png' 2x type("image/png"), url(/absolute.png) 3x);
  mask-image: -webkit-image-set("mask.png" 1x);
  content: "small.png";
}`;
  const root = await fixture(t, { "src/entry.css": css });
  assert.equal(
    await bundleCss(join(root, "src/entry.css"), { outDir: join(root, "dist") }),
    css
      .replace('IMAGE-SET("small.png"', 'IMAGE-SET("../src/small.png"')
      .replace("'img@2x.png'", "'../src/img@2x.png'")
      .replace('"mask.png"', '"../src/mask.png"'),
  );
});

test("bundling preserves external imports only when their original order is expressible", async (t) => {
  const root = await fixture(t, {
    "entry.css": '@layer base;\n@import "early.css";\n@import "/remote.css" screen;\n@import "local.css";',
    "early.css": '@import "/remote.css" screen;',
    "local.css": ".a { color: red; }",
    "late.css": '@import "local.css";\n@import "/remote.css";',
    "layered.css": '@import "early.css" layer(inner);',
    "order.css": '@import "defines-layer.css";\n@import "/remote.css";',
    "defines-layer.css": '@import "/earlier.css";\n@layer ui;',
    "condition.css": '@import "local.css" layer(inner) supports(display: grid);',
    "empty-layer.css": '@import "local.css" layer();',
    "namespace.css": '@import "local.css";\n@namespace url("urn:example");',
    "after-rule.css": '.a {}\n@import "local.css";',
  });
  const bundled = await bundleCss(join(root, "entry.css"));
  assert.match(
    bundled,
    /^@layer base;\s*@import "\/remote\.css" screen;\s*@import "\/remote\.css" screen;\s*\.a/,
  );
  for (const file of ["late.css", "layered.css", "order.css"]) {
    await assert.rejects(bundleCss(join(root, file)), /cannot stay in cascade order/);
  }
  await assert.rejects(bundleCss(join(root, "condition.css")), /Unsupported CSS @import modifiers/);
  await assert.rejects(bundleCss(join(root, "empty-layer.css")), /Unsupported CSS @import modifiers/);
  await assert.rejects(bundleCss(join(root, "namespace.css")), /Cannot bundle CSS @namespace/);
  await assert.rejects(bundleCss(join(root, "after-rule.css")), /@import follows another rule/);
});

test("bundling detects symlink cycles and reports the importing file for missing imports", async (t) => {
  const root = await fixture(t, {
    "entry.css": '@import "loop.css";',
    "missing.css": '@import "missing-package/css";',
  });
  await symlink("entry.css", join(root, "loop.css"));
  await assert.rejects(bundleCss(join(root, "entry.css")), /Circular CSS import: .*entry\.css/);
  await assert.rejects(
    bundleCss(join(root, "missing.css")),
    /Cannot resolve CSS @import "missing-package\/css" from .*missing\.css/,
  );
});

test("bundling reports unreadable and invalid UTF-8 stylesheets with their paths", async (t) => {
  const root = await fixture(t, {
    "src/entry.css": '@import "encoding.css";',
    "src/encoding.css": Uint8Array.of(0xff),
  });
  await assert.rejects(bundleCss(join(root, "missing.css")), /Cannot resolve CSS stylesheet .*missing\.css/);
  await assert.rejects(
    bundleCss(join(root, "src/entry.css")),
    /Invalid UTF-8 in CSS stylesheet .*encoding\.css/,
  );
});

test("bundling exposes every relative URL to a validator before rewriting it", async (t) => {
  const root = await fixture(t, {
    "src/entry.css": '@import "../node_modules/pkg/style.css";\n@import "local.css";',
    "src/local.css": ".local { background: url(./icon.svg); }",
    "src/icon.svg": "",
    "node_modules/pkg/style.css": String.raw`.pkg {
  background: url(./icon\ svg.svg?v=1#frag);
  mask: url("mask.svg");
  list-style-image: url(?version);
  color: url(#icon), url(data:image/svg+xml,<svg/>), url(/root.svg);
  cursor: url(D:/assets/cursor.cur), auto;
}`,
    "node_modules/pkg/icon svg.svg": "",
    "node_modules/pkg/vars.css": ':root { --image: image-set("pixel.svg" 1x); }',
    "src/merge.css": '@import "../node_modules/pkg/vars.css";',
  });
  const entry = join(root, "src/entry.css");
  /** @type {{ file: string, url: string, target: string }[]} */
  const references = [];
  const validateUrl = (reference) => references.push(reference);

  await bundleCss(entry, { outDir: join(root, "dist"), validateUrl });

  assert.deepEqual(
    references.map(({ file, url, target }) => ({
      file: file.endsWith("style.css") ? "pkg/style.css" : "local.css",
      url,
      target: target.slice(root.length + 1),
    })),
    [
      {
        file: "pkg/style.css",
        url: "./icon svg.svg?v=1#frag",
        target: join("node_modules", "pkg", "icon svg.svg"),
      },
      { file: "pkg/style.css", url: "mask.svg", target: join("node_modules", "pkg", "mask.svg") },
      {
        file: "pkg/style.css",
        url: "?version",
        target: join("node_modules", "pkg", "style.css"),
      },
      { file: "local.css", url: "./icon.svg", target: join("src", "icon.svg") },
    ],
  );

  // A custom property's image-set() URL is ambiguous once sheets merge; the
  // validator still sees it before the bundler refuses the merge.
  const custom = [];
  await bundleCss(join(root, "node_modules/pkg/vars.css"), {
    validateUrl: ({ url, target }) => custom.push({ url, target: target.slice(root.length + 1) }),
  });
  assert.deepEqual(custom, [{ url: "pixel.svg", target: join("node_modules", "pkg", "pixel.svg") }]);
  await assert.rejects(
    bundleCss(join(root, "src/merge.css"), {
      validateUrl: () => {
        throw new Error("rejected before the custom property");
      },
    }),
    /rejected before the custom property/,
  );
  await assert.rejects(
    bundleCss(join(root, "src/merge.css")),
    /Relative CSS image-set\(\) URL in custom property --image/,
  );

  // A URL written as an absolute drive path is a CSS scheme, not a local file,
  // so it never reaches the validator and stays as authored.
  const raw = await bundleCss(entry, { outDir: join(root, "dist") });
  assert.ok(raw.includes("url(D:/assets/cursor.cur)"));
});

test("a validator rejection reaches the caller and can enforce an asset policy", async (t) => {
  const root = await fixture(t, {
    "src/entry.css": '@import "../node_modules/pkg/style.css";\n@import "local.css";',
    "src/local.css": ".local { background: url(./icon.svg); }",
    "src/icon.svg": "",
    "node_modules/pkg/style.css": ".pkg { background: url(./icon.svg); }",
  });
  const validateUrl = ({ file }) => {
    if (file.includes("node_modules")) {
      throw new Error(`Package stylesheet asset cannot be served: ${file}`);
    }
  };

  await assert.rejects(
    bundleCss(join(root, "src/entry.css"), { outDir: join(root, "dist"), validateUrl }),
    /Package stylesheet asset cannot be served: .*node_modules[/\\]pkg[/\\]style\.css/,
  );
  await assert.doesNotReject(
    bundleCss(join(root, "src/entry.css"), { outDir: join(root, "dist"), validateUrl: () => {} }),
  );
});

test("url validation runs even when the bundle keeps the stylesheet's directory", async (t) => {
  const root = await fixture(t, {
    "node_modules/pkg/style.css": ".pkg { background: url(./icon.svg); }",
  });
  const source = join(root, "node_modules/pkg/style.css");
  /** @type {string[]} */
  const targets = [];

  // Without outDir the source directory is the output directory, so the path
  // is copied as written; the policy must still see it.
  await bundleCss(source, { validateUrl: ({ target }) => targets.push(target) });
  assert.deepEqual(targets, [join(root, "node_modules", "pkg", "icon.svg")]);
  await assert.rejects(
    bundleCss(source, {
      validateUrl: () => {
        throw new Error("rejected");
      },
    }),
    /rejected/,
  );
});

test("an asynchronous validator is rejected without leaving a rejection", async (t) => {
  const root = await fixture(t, { "entry.css": ".a { background: url(icon.svg); }" });
  const entry = join(root, "entry.css");

  for (const validateUrl of [async () => {}, async () => Promise.reject(new Error("Rejected"))]) {
    await assert.rejects(bundleCss(entry, { validateUrl }), /validateUrl must be synchronous/);
  }
  // Let a stray rejection reach the test runner: none should.
  await new Promise((resolve) => setImmediate(resolve));
});

test("bundling can refuse external imports for a closed distribution", async (t) => {
  const root = await fixture(t, {
    "entry.css": '@import "https://example.com/fonts.css";\n.a { color: red; }',
    "absolute.css": '@import "/remote.css";\n.a { color: red; }',
    "upper.css": '@IMPORT "https://example.com/fonts.css";\n.a { color: red; }',
    "text.css": '.a { content: "@import"; } /* @import "/x.css" */',
    "local.css": '@import "part.css";\n.a { color: red; }',
    "part.css": ".b { color: blue; }",
  });

  await assert.rejects(
    bundleCss(join(root, "entry.css"), { allowExternalImports: false }),
    /External CSS @import is not allowed in .*entry\.css: https:\/\/example\.com\/fonts\.css/,
  );
  await assert.rejects(
    bundleCss(join(root, "absolute.css"), { allowExternalImports: false }),
    /External CSS @import is not allowed in .*absolute\.css: \/remote\.css/,
  );
  await assert.rejects(
    bundleCss(join(root, "upper.css"), { allowExternalImports: false }),
    /External CSS @import is not allowed/,
  );
  // Strings and comments are not imports, and local graphs still flatten.
  assert.equal(
    await bundleCss(join(root, "text.css"), { allowExternalImports: false }),
    '.a { content: "@import"; } /* @import "/x.css" */',
  );
  assert.ok(
    (await bundleCss(join(root, "local.css"), { allowExternalImports: false })).includes(
      ".b { color: blue; }",
    ),
  );
});
