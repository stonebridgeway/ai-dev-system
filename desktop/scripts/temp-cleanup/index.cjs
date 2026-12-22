// electron-winstaller uses temp.track() and temp.mkdir("si-"). The two
// cleanup calls in temp@0.9.4 take literal paths, never glob expressions.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(os.tmpdir());

function options(target, { maxBusyTries = 0 } = {}) {
  if (!path.isAbsolute(target) || path.dirname(path.resolve(target)) !== root || path.resolve(target) === root) {
    throw new Error("Expected an entry directly inside the build temp directory");
  }
  return { recursive: true, force: true, maxRetries: maxBusyTries };
}

module.exports = function remove(target, opts, callback) {
  let settings;
  try {
    settings = options(target, opts);
  } catch (error) {
    return process.nextTick(callback, error);
  }
  fs.rm(target, settings, callback);
};

module.exports.sync = function removeSync(target, opts) {
  fs.rmSync(target, options(target, opts));
};
