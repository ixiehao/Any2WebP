// Public downloads are updated independently of the desktop build version.
export const version = "0.3.0";
export const windowsVersion = "0.2.32";

const repo = "https://github.com/ixiehao/Any2WebP";
export const asset = `Any2WebP-${version}-Mac-AppleSilicon-Notarized.dmg`;
export const intelAsset = `Any2WebP-${version}-Mac-Intel-Notarized.dmg`;
export const dmg = repo + "/releases/download/v" + version + "/" + asset;
export const intelDmg = repo + "/releases/download/v" + version + "/" + intelAsset;
export const windowsTag = "v" + windowsVersion + "-preview";
export const windowsExe = repo + "/releases/download/" + windowsTag + "/Any2WebP-" + windowsVersion + "-windows-preview_x64-setup.exe";
