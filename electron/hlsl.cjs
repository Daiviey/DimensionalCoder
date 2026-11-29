/**
 * Locating fxc for the HLSL Check-syntax action.
 *
 * fxc is not usually on PATH: it ships inside the Windows SDK at
 * `<Kits>\10\bin\<version>\<arch>\fxc.exe`, so every installed version is
 * probed and the newest one is used. dxc would accept `-T ps_5_0` but promotes
 * the profile to 6.0, which is not the shader this target writes, so the check
 * deliberately looks for fxc and compiles a real ps_5_0.
 */
const fs = require("fs");
const path = require("path");

/** The profile and entry point the HLSL generator always writes. */
const FXC_PROFILE = "ps_5_0";
const FXC_ENTRY = "main";

async function isFile(file) {
  try {
    await fs.promises.access(file, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * The newest SDK's fxc.exe for this machine, or null when the SDK is absent.
 * `env` and `arch` are parameters so the probe can be tested without electron.
 */
async function fxcFromSdk(env = process.env, arch = process.arch) {
  // The Kits folder is under Program Files (x86) on every Windows build, 32- or
  // 64-bit, so ProgramW6432 is not a useful fallback; the env var is.
  const roots = new Set();
  if (env.WindowsSdkDir) roots.add(path.join(env.WindowsSdkDir, "bin"));
  const programFilesX86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  roots.add(path.join(programFilesX86, "Windows Kits", "10", "bin"));

  const archDirs =
    arch === "arm64" ? ["arm64", "x64", "x86"] : arch === "ia32" ? ["x86"] : ["x64", "x86"];

  for (const root of roots) {
    let entries;
    try {
      entries = await fs.promises.readdir(root);
    } catch {
      continue;
    }
    // `bin` also holds arch links (x64, x86, arm64); only version folders are
    // SDK installs. Newest first: 10.0.26100.0 sorts above 10.0.19041.0.
    const versions = entries
      .filter((name) => /^\d+(?:\.\d+)*$/.test(name))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const version of versions) {
      for (const archDir of archDirs) {
        const candidate = path.join(root, version, archDir, "fxc.exe");
        if (await isFile(candidate)) return candidate;
      }
    }
  }
  return null;
}

/** The fxc command line for one generated shader. */
function fxcArgs(file, output) {
  return ["-nologo", "-T", FXC_PROFILE, "-E", FXC_ENTRY, file, "-Fo", output];
}

// Only what the main process uses: the profile and entry point stay private so
// a caller cannot ask for a different shader than the one the generator writes.
module.exports = { fxcArgs, fxcFromSdk };
