import JSZip from "jszip";
import { bundleImports, ExtensionPackageError, fingerprint, packExtension, readExtensionZip, rewriteRuntimeImports, validateManifest, validatePackage } from "./package";
import { compareVersions, EXTENSION_API_VERSION, isCompatibleApiVersion } from "./api";
import { fakePackage } from "./testing";

describe("extension packages", () => {
  it("packs and reads back a package with style.css and client.js", async () => {
    const pkg = fakePackage("hello-module", { style: ".a{}", client: "console.log(1)" });
    const back = await readExtensionZip(await packExtension(pkg));
    expect(back).toEqual(pkg);
  });

  it("accepts a ZIP wrapped in one folder (macOS Compress)", async () => {
    const zip = new JSZip();
    const pkg = fakePackage("wrapped-ext", { kind: "component" });
    zip.file("wrapped-ext/manifest.json", JSON.stringify(pkg.manifest));
    zip.file("wrapped-ext/bundle.js", pkg.files["bundle.js"]);
    zip.file("__MACOSX/wrapped-ext/._bundle.js", "junk");
    const back = await readExtensionZip(await zip.generateAsync({ type: "uint8array" }));
    expect(back.manifest).toMatchObject({ id: "wrapped-ext", kind: "component" });
  });

  it("reports precise errors", async () => {
    await expect(readExtensionZip(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ code: "invalidZip" });
    const empty = new JSZip();
    empty.file("readme.txt", "hi");
    await expect(readExtensionZip(await empty.generateAsync({ type: "uint8array" }))).rejects.toMatchObject({ code: "missingManifest" });
    const noBundle = new JSZip();
    noBundle.file("manifest.json", JSON.stringify(fakePackage("x-ext").manifest));
    await expect(readExtensionZip(await noBundle.generateAsync({ type: "uint8array" }))).rejects.toMatchObject({ code: "missingEntry" });
    const err = (() => {
      try {
        validateManifest({ id: "A", kind: "plugin", version: "1", apiVersion: "1.0.0", entry: "main.js", extra: true });
      } catch (e) {
        return e as ExtensionPackageError;
      }
    })()!;
    expect(err.code).toBe("invalidManifest");
    expect(err.details!.length).toBeGreaterThanOrEqual(5);
    expect(() => validateManifest({ ...fakePackage("x-ext").manifest, apiVersion: "0.1.0" })).toThrow(/not supported/);
    expect(() => validateManifest({ ...fakePackage("x-ext").manifest, id: "default" })).toThrow(/reserved/);
    expect(() => validatePackage({ manifest: { ...fakePackage("x-ext").manifest, client: "client.js" }, files: { "bundle.js": "export default {}" } })).toThrow(/client\.js/);
    expect(() => validatePackage({ manifest: fakePackage("x-ext").manifest, files: { "bundle.js": 'import d from "dayjs"; export default {}' } })).toThrow(/dayjs/);
  });

  it("lists bare imports and rewrites only the runtime ones", () => {
    const code = `import{jsx as e}from"react/jsx-runtime";import * as R from '@agent-doc/runtime';import { a } from "./local.js";const m = import("react");import x from "dayjs";`;
    expect(bundleImports(code)).toEqual(["@agent-doc/runtime", "dayjs", "react", "react/jsx-runtime"]);
    const out = rewriteRuntimeImports(code, (s) => `/rt/${s}.js`);
    expect(out).toContain('from"/rt/react/jsx-runtime.js"');
    expect(out).toContain("from '/rt/@agent-doc/runtime.js'");
    expect(out).toContain('import("/rt/react.js")');
    expect(out).toContain('from "dayjs"');
    expect(out).toContain('from "./local.js"');
  });

  it("versions and fingerprints", () => {
    expect(compareVersions("1.2.0", "1.10.0")).toBe(-1);
    expect(isCompatibleApiVersion(EXTENSION_API_VERSION)).toBe(true);
    expect(isCompatibleApiVersion("1.0")).toBe(false);
    const p = fakePackage("a-ext", { client: "x()" });
    expect(fingerprint(p.manifest, p.files)).toBe(fingerprint(p.manifest, { ...p.files }));
    expect(fingerprint(p.manifest, p.files)).not.toBe(fingerprint(p.manifest, { ...p.files, "client.js": "y()" }));
  });
});
