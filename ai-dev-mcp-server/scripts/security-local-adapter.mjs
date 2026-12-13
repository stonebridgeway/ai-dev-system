import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const ADAPTER_PATH = "scripts/temp-cleanup";
const PACKAGE_NAME = "ai-dev-temp-cleanup";
const PACKAGE_VERSION = "1.0.0";
const LINK_NAME = "rimraf";
const FILE_HASHES = Object.freeze({
  "README.md": "8783926994c77fcc7e3ebc866558724f0ccd093d743ce01580438d72a0199870aca8d52782b5adc6a7c1fb984f76ea114536ad555a86878d0da686dfaf835f65",
  "index.cjs": "1c0a909432af6e9dfb5b9c5f99097e633a17c720060125799075d90cfe53f31b01eb4c1a7c291ab9514968aef68a1ccc696cef18605dfc799e3b8cf0893abd3a",
  "package.json": "8354184859968c0754a33eba4d745a01f1ff0617221df7f8cb3b8879b3340f50dc898b0d277d70713a0630669f4a9c0bc5d9b07059162b96cb61664a5e432a55"
});

async function listFiles(directory, relative = "") {
  const result = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const name = relative ? `${relative}/${entry.name}` : entry.name;
    const fullPath = path.join(directory, entry.name);
    const stat = await fs.lstat(fullPath);
    if (stat.isSymbolicLink()) throw new Error(`${name}: symbolic links are not allowed`);
    if (stat.isDirectory()) throw new Error(`${name}: subdirectories are not allowed`);
    else if (stat.isFile()) result.push([name, fullPath]);
    else throw new Error(`${name}: unsupported filesystem entry`);
  }
  return result;
}

export async function verifyLocalDesktopAdapter(desktopRoot, manifest, lock) {
  const findings = [];
  const add = (message) => findings.push(`desktop local rimraf: ${message}`);
  if (manifest.devDependencies?.[LINK_NAME] !== `file:${ADAPTER_PATH}`) {
    add(`desktop/package.json must pin rimraf to file:${ADAPTER_PATH}.`);
  }
  if (Object.hasOwn(manifest.dependencies ?? {}, LINK_NAME) || Object.hasOwn(manifest.optionalDependencies ?? {}, LINK_NAME)) {
    add("rimraf must not be a runtime dependency.");
  }
  if (lock.packages?.[""]?.devDependencies?.[LINK_NAME] !== `file:${ADAPTER_PATH}`) {
    add(`desktop/package-lock.json root devDependencies must pin rimraf to file:${ADAPTER_PATH}.`);
  }
  const link = lock.packages?.[`node_modules/${LINK_NAME}`];
  if (link?.resolved !== ADAPTER_PATH || link?.link !== true || Object.hasOwn(link ?? {}, "version")) {
    add(`desktop/package-lock.json node_modules/${LINK_NAME} must be a versionless link to ${ADAPTER_PATH}.`);
  }
  const target = lock.packages?.[ADAPTER_PATH];
  if (target?.name !== PACKAGE_NAME || target?.version !== PACKAGE_VERSION || target?.dev !== true) {
    add(`desktop/package-lock.json ${ADAPTER_PATH} must identify ${PACKAGE_NAME}@${PACKAGE_VERSION} as dev-only.`);
  }

  const adapterDir = path.join(desktopRoot, ...ADAPTER_PATH.split("/"));
  let actual;
  try {
    for (const directory of [path.join(desktopRoot, "scripts"), adapterDir]) {
      const stat = await fs.lstat(directory);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`${path.relative(desktopRoot, directory).replaceAll("\\", "/")}: expected a real directory`);
    }
    actual = await listFiles(adapterDir);
  } catch (error) {
    add(`cannot verify ${ADAPTER_PATH}: ${error.message}`);
    return findings;
  }
  const expectedFiles = Object.keys(FILE_HASHES).sort();
  const actualFiles = actual.map(([name]) => name).sort();
  for (const name of expectedFiles) if (!actualFiles.includes(name)) add(`${name} is missing.`);
  for (const name of actualFiles) if (!Object.hasOwn(FILE_HASHES, name)) add(`${name} is not an approved package file.`);
  for (const [name, fullPath] of actual) {
    if (!Object.hasOwn(FILE_HASHES, name)) continue;
    const bytes = await fs.readFile(fullPath);
    const normalized = Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
    const digest = createHash("sha512").update(normalized).digest("hex");
    if (digest !== FILE_HASHES[name]) add(`${name} SHA-512 does not match the approved file.`);
  }
  return findings;
}
