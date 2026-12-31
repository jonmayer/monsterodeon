/*
  Look up a Mastodon-compatible instance and choose token-setup instructions
  for the software it is running.
*/

const SOFTWARE_NAMES = {
  mastodon: "Mastodon",
  hometown: "Hometown",
  fedibird: "Fedibird",
  gotosocial: "GoToSocial",
  akkoma: "Akkoma",
  pleroma: "Pleroma",
  pixelfed: "Pixelfed",
  misskey: "Misskey",
  sharkey: "Sharkey",
  firefish: "Firefish",
  calckey: "Calckey",
  iceshrimp: "Iceshrimp",
  foundkey: "Foundkey",
  cherrypick: "CherryPick",
  friendica: "Friendica",
};

const MASTODON_FAMILY = new Set(["mastodon", "hometown", "fedibird"]);
const MISSKEY_FAMILY = new Set([
  "misskey",
  "sharkey",
  "firefish",
  "calckey",
  "iceshrimp",
  "foundkey",
  "cherrypick",
]);
const PLEROMA_FAMILY = new Set(["akkoma", "pleroma"]);

function isLocalHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/** Turn a typed instance address into an https origin. */
export function normalizeInstanceUrl(value) {
  let raw = String(value || "").trim();
  if (!raw) throw new Error("Enter a Mastodon instance.");
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) raw = `https://${raw}`;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Enter a valid Mastodon instance URL.");
  }
  if (url.username || url.password) {
    throw new Error("Enter a Mastodon instance URL without a username or password.");
  }
  if (url.protocol === "http:" && isLocalHost(url.hostname)) return url.origin;
  if (url.protocol !== "https:") {
    throw new Error("The Mastodon instance URL must start with https://.");
  }
  return url.origin;
}

export function softwareDisplayName(software) {
  const key = String(software || "").trim().toLowerCase();
  if (SOFTWARE_NAMES[key]) return SOFTWARE_NAMES[key];
  if (!key) return "unknown software";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function softwareFamily(software) {
  const key = String(software || "").trim().toLowerCase();
  if (MASTODON_FAMILY.has(key)) return "mastodon";
  if (key === "gotosocial") return "gotosocial";
  if (PLEROMA_FAMILY.has(key)) return "pleroma";
  if (key === "pixelfed") return "pixelfed";
  if (MISSKEY_FAMILY.has(key)) return "misskey";
  return "unknown";
}

/** Guess the software from a Mastodon instance record when nodeinfo is missing. */
export function inferSoftwareFromInstance(instance) {
  const version = String(instance?.version || "");
  const source = String(instance?.source_url || instance?.sourceUrl || "").toLowerCase();
  if (instance?.pleroma) {
    return /akkoma/i.test(version) ? "akkoma" : "pleroma";
  }
  if (/pixelfed/i.test(version) || source.includes("pixelfed")) return "pixelfed";
  if (/akkoma/i.test(version) || source.includes("akkoma")) return "akkoma";
  if (/pleroma/i.test(version) || source.includes("pleroma")) return "pleroma";
  if (source.includes("gotosocial") || source.includes("superseriousbusiness")) return "gotosocial";
  if (source.includes("hometown")) return "hometown";
  if (source.includes("fedibird")) return "fedibird";
  if (source.includes("mastodon") || source.includes("glitch-soc") || /\+glitch\b/i.test(version)) {
    return "mastodon";
  }
  if (/^\d+\.\d+/.test(version)) return "mastodon";
  return "";
}

function sameOriginHref(origin, href) {
  try {
    const url = new URL(href, origin);
    return url.origin === origin ? url.href : "";
  } catch {
    return "";
  }
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function looksLikeInstance(data) {
  return Boolean(data && (data.version || data.title || data.uri || data.domain));
}

async function loadNodeinfo(origin) {
  const wellKnown = await fetchJson(`${origin}/.well-known/nodeinfo`);
  const links = Array.isArray(wellKnown?.links) ? wellKnown.links : [];
  const preferred = links.find((link) => String(link?.rel || "").includes("schema/2.0"))
    || links.find((link) => String(link?.rel || "").includes("schema/2.1"))
    || links[0];
  const hrefs = [
    preferred?.href,
    `${origin}/nodeinfo/2.0`,
    `${origin}/nodeinfo/2.0.json`,
    `${origin}/api/nodeinfo/2.0.json`,
  ];
  for (const href of hrefs) {
    const safe = sameOriginHref(origin, href);
    if (!safe) continue;
    const data = await fetchJson(safe);
    if (data?.software?.name) return data;
  }
  return null;
}

async function loadInstanceRecord(origin) {
  for (const path of ["/api/v2/instance", "/api/v1/instance"]) {
    const data = await fetchJson(`${origin}${path}`);
    if (looksLikeInstance(data)) return data;
  }
  return null;
}

/**
 * Confirm the instance is reachable, identify its software, and require the
 * Mastodon API that Monsterodeon uses.
 */
export async function inspectInstance(value) {
  const origin = normalizeInstanceUrl(value);
  let nodeinfo = null;
  let instance = null;
  try {
    nodeinfo = await loadNodeinfo(origin);
  } catch {
    nodeinfo = null;
  }
  try {
    instance = await loadInstanceRecord(origin);
  } catch {
    instance = null;
  }

  const software = String(nodeinfo?.software?.name || inferSoftwareFromInstance(instance) || "")
    .trim()
    .toLowerCase();
  const version = String(nodeinfo?.software?.version || instance?.version || "").trim();
  const softwareName = softwareDisplayName(software);

  if (!instance) {
    if (software) {
      throw new Error(
        `This instance is running ${softwareName}, which does not provide the Mastodon API Monsterodeon needs.`,
      );
    }
    throw new Error("That Mastodon instance could not be reached.");
  }

  return {
    origin,
    software: software || "unknown",
    softwareName: software ? softwareName : "unknown software",
    version,
    title: String(instance.title || instance.domain || instance.uri || "").trim(),
    instance,
  };
}

function mastodonGuide(origin) {
  return {
    href: `${origin}/settings/applications/new`,
    linkLabel: "Open the new-application page",
    intro: "On Mastodon, create the token from Development in your account preferences:",
    steps: [
      "Open the link above and sign in if the instance asks.",
      "The New application form should open. If you land on Development instead, click New application.",
      "Enter an application name, such as Monsterodeon.",
      "Leave Application website blank unless you want to identify this page.",
      "If the form asks for a Redirect URI, leave the default urn:ietf:wg:oauth:2.0:oob. Monsterodeon does not use it.",
      "Enable the read and write scopes. The live pane needs read, and posting needs write.",
      "Submit the form, then open the application you just created.",
      "Copy Your access token and paste it below.",
    ],
  };
}

function gotosocialGuide(origin) {
  return {
    href: `${origin}/settings/user/applications/new`,
    linkLabel: "Open the GoToSocial new-application page",
    intro: "On GoToSocial, create a managed application in the settings panel, then request a token for it:",
    steps: [
      "Open the link above and sign in if the instance asks.",
      "Enter an application name, such as Monsterodeon.",
      "Set scopes to read write. The default is only read, which cannot post.",
      `Add this redirect URI so the settings panel can show the token: ${origin}/settings/user/applications/callback`,
      "Create the application, then open it from the Applications list.",
      "Request an access token, sign in, and allow the application.",
      "Copy the access token and paste it below.",
    ],
  };
}

function pixelfedGuide(origin) {
  return {
    href: `${origin}/settings/applications`,
    linkLabel: "Open the Pixelfed applications page",
    intro: "On Pixelfed, create a personal access token from Applications:",
    steps: [
      "Open the link above and sign in if the instance asks.",
      "Click Create New Token.",
      "Enter an application name, such as Monsterodeon.",
      "Enable the read and write scopes.",
      "Create the token. Pixelfed shows it once, so copy it before leaving the page.",
      "Paste the token below.",
    ],
  };
}

function misskeyGuide(origin, softwareName) {
  return {
    href: `${origin}/settings/api`,
    linkLabel: `Open the ${softwareName} API settings page`,
    intro: `On ${softwareName}, create an access token from Settings, then API:`,
    steps: [
      "Open the link above and sign in if the instance asks.",
      "Create a new access token and name it Monsterodeon.",
      "Grant the permissions needed to read your account and notes, and to create notes.",
      "Copy the access token and paste it below.",
    ],
  };
}

function pleromaGuide(origin, softwareName) {
  return {
    href: `${origin}/settings`,
    linkLabel: `Open the ${softwareName} settings page`,
    intro: `${softwareName} can create a token from the Mastodon interface when that interface is installed:`,
    steps: [
      "Open the link above and sign in if the instance asks.",
      `If this instance also offers the Mastodon interface, open ${origin}/web/settings/applications/new.`,
      "On that Mastodon form, create an application named Monsterodeon with the read and write scopes.",
      "Leave the Redirect URI as urn:ietf:wg:oauth:2.0:oob if the form asks for one.",
      "Submit the form, open the application, and copy Your access token.",
      "The default Akkoma or Pleroma settings page can revoke tokens, but it cannot create a new one.",
      "Paste the token below.",
    ],
  };
}

function unknownGuide(origin) {
  return {
    href: origin,
    linkLabel: "Open the instance",
    intro: "Create an access token in this instance's settings. The exact page depends on the software:",
    steps: [
      "Open the link above and sign in.",
      "Look for Development, Applications, or API in the account settings.",
      "Create an application or token named Monsterodeon.",
      "Grant read and write permission. The live pane needs read, and posting needs write.",
      "If a Redirect URI is required, use urn:ietf:wg:oauth:2.0:oob.",
      "Copy the access token and paste it below.",
    ],
  };
}

/** Instructions and the closest token page for the detected software. */
export function tokenGuide(software, origin) {
  const family = softwareFamily(software);
  const softwareName = softwareDisplayName(software);
  if (family === "mastodon") return mastodonGuide(origin);
  if (family === "gotosocial") return gotosocialGuide(origin);
  if (family === "pixelfed") return pixelfedGuide(origin);
  if (family === "misskey") return misskeyGuide(origin, softwareName);
  if (family === "pleroma") return pleromaGuide(origin, softwareName);
  return unknownGuide(origin);
}
