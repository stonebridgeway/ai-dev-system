# Cleanup for the Windows build toolchain

The desktop ships an NSIS installer. The builder also installs its Squirrel peer,
which pulls in `electron-winstaller`, `temp@0.9.4`, `rimraf@2` and `glob@7`.
The last two depend on callback APIs that modern glob packages no longer provide.

The desktop manifest maps the installer’s `temp@0.9.4` cleanup dependency to this
private development package. It handles the two calls used by that version of
`temp` with Node’s `fs.rm` and `fs.rmSync`. Only direct entries under the build
process’s temporary directory are accepted. Paths are literal, including braces
and brackets. This module has no glob support.

The separate `@electron/asar` override moves archive creation to a release using
the patched glob API. Keep both paths covered when upgrading electron-builder.
Once the upstream dependency tree drops the legacy cleanup path, remove the
`rimraf` development dependency, its override, this directory and the associated
unit test together. Recheck `npm ci`, `npm ls --all`, `npm audit`, the desktop
tests and the packaged application on each supported platform.
