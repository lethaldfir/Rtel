#!/usr/bin/env python3
"""
Shared utilities, curated feed allowlist, safety checks, and status tracking
for the modular LethalDFIR threat-intelligence pipeline.
Uses only Python 3.11 standard library.
"""

from __future__ import annotations

import datetime as dt
import gzip
import html
import ipaddress
import json
import os
import re
import socket
import ssl
import tempfile
import urllib.parse
import urllib.request
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "pipeline"
SNAPSHOT_PATH = ROOT / "public" / "assets" / "snapshot-latest.json.gz"
OUTPUT_PATH = ROOT / "public" / "assets" / "threat-blogs.json"

STAGE_FILES = {
    "rss": DATA_DIR / "01_rss_items.json",
    "articles": DATA_DIR / "02_articles.json",
    "iocs": DATA_DIR / "03_iocs.json",
    "entities": DATA_DIR / "04_entities.json",
    "summaries": DATA_DIR / "05_summaries.json",
    "status": DATA_DIR / "status.json",
}

USER_AGENT = "Mozilla/5.0 (compatible; LethalDFIR-Intel/1.0; +https://lethaldfir.com)"
MAX_FEED_BYTES = 4 * 1024 * 1024
MAX_ARTICLE_BYTES = 1_500_000
MAX_PER_FEED = 200
MAX_TOTAL_ARTICLES = 1000
FETCH_TIMEOUT = 12
DEFAULT_SINCE = "2026-12-01"

FEEDS: list[tuple[str, str]] = [
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/"),
    ("The Hacker News", "https://feeds.feedburner.com/TheHackersNews"),
    ("The DFIR Report", "https://thedfirreport.com/feed/"),
    ("Unit 42", "https://unit42.paloaltonetworks.com/feed/"),
    ("Microsoft Security", "https://www.microsoft.com/en-us/security/blog/feed/"),
    ("Krebs on Security", "https://krebsonsecurity.com/feed/"),
    ("CISA Advisories", "https://www.cisa.gov/cybersecurity-advisories/all.xml"),
    ("The Record", "https://therecord.media/feed"),
    ("Red Canary", "https://redcanary.com/blog/feed/"),
    ("Huntress", "https://www.huntress.com/blog/rss.xml"),
    ("Malwarebytes Labs", "https://www.malwarebytes.com/blog/feed/index.xml"),
    ("Rapid7", "https://www.rapid7.com/blog/rss/"),
    ("SANS ISC", "https://isc.sans.edu/rssfeed.xml"),
]

BENIGN_DOMAINS = {
    "bleepingcomputer.com", "thehackernews.com", "feedburner.com", "feeds.feedburner.com",
    "krebsonsecurity.com", "cisa.gov", "us-cert.gov", "paloaltonetworks.com", "unit42.paloaltonetworks.com",
    "microsoft.com", "learn.microsoft.com", "docs.microsoft.com", "portal.msrc.microsoft.com",
    "thedfirreport.com", "rapid7.com", "sans.edu", "isc.sans.edu", "therecord.media",
    "redcanary.com", "huntress.com", "malwarebytes.com", "threatpost.com", "darkreading.com",
    "securityweek.com", "wired.com", "arstechnica.com", "techcrunch.com", "reuters.com",
    "bloomberg.com", "nytimes.com", "wsj.com", "forbes.com", "bbc.com", "bbc.co.uk",
    "theguardian.com", "wikipedia.org", "en.wikipedia.org", "mitre.org", "attack.mitre.org",
    "nvd.nist.gov", "nist.gov", "cve.org", "cve.mitre.org", "github.com", "gist.github.com",
    "raw.githubusercontent.com", "gitlab.com", "twitter.com", "x.com", "linkedin.com",
    "facebook.com", "youtube.com", "youtu.be", "instagram.com", "reddit.com", "mastodon.social",
    "t.me", "discord.com", "discord.gg", "medium.com", "substack.com", "wordpress.com",
    "wordpress.org", "w3.org", "schema.org", "xmlns.com", "ogp.me", "googleapis.com",
    "googleusercontent.com", "gstatic.com", "google.com", "google-analytics.com", "googletagmanager.com",
    "cloudflare.com", "cdnjs.cloudflare.com", "akamai.net", "amazonaws.com", "azure.com",
    "windows.net", "office.com", "office365.com", "live.com", "apple.com", "icloud.com",
    "mozilla.org", "mozilla.com", "adobe.com", "oracle.com", "cisco.com", "ibm.com",
    "vmware.com", "broadcom.com", "fortinet.com", "crowdstrike.com", "sentinelone.com",
    "mandiant.com", "recordedfuture.com", "sophos.com", "kaspersky.com", "eset.com",
    "bitdefender.com", "trellix.com", "proofpoint.com", "zscaler.com", "okta.com",
    "slack.com", "zoom.us", "atlassian.com", "salesforce.com", "dropbox.com", "box.com",
    "virustotal.com", "urlscan.io", "hybrid-analysis.com", "any.run", "abuse.ch",
    "shodan.io", "censys.io", "haveibeenpwned.com", "ransomware.live", "example.com",
    "example.org", "example.net", "localhost", "gravatar.com", "wp.com", "s0.wp.com",
    "bleepstatic.com", "blogger.com", "bp.blogspot.com", "imgur.com",
    "unsplash.com", "pexels.com", "doubleclick.net", "adservice.google.com", "vimeo.com",
    "feedproxy.google.com", "addtoany.com", "sharethis.com", "linktr.ee", "apple.news",
    "news.google.com", "t.co", "bit.ly", "ow.ly", "tinyurl.com", "dub.sh",
    "fbi.gov", "ic3.gov", "justice.gov", "treasury.gov", "europol.europa.eu", "ncsc.gov.uk",
    "cyber.gov.au", "cert.org", "kb.cert.org", "us-cert.cisa.gov", "msrc.microsoft.com",
    "techcommunity.microsoft.com", "security.microsoft.com", "defender.microsoft.com",
    "talosintelligence.com", "welivesecurity.com", "securelist.com", "symantec.com",
    "checkpoint.com", "research.checkpoint.com", "elastic.co", "splunk.com", "datadoghq.com",
    "wiz.io", "snyk.io", "npmjs.com", "pypi.org", "docker.com", "hub.docker.com",
    "archive.org", "web.archive.org", "bleepingcomputer.info", "feeds.feedblitz.com",
    "cdn.jsdelivr.net", "unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com",
    "creativecommons.org", "cookiebot.com", "onetrust.com", "hubspot.com", "marketo.com",
    "pardot.com", "mailchimp.com", "zendesk.com", "intercom.io", "qualtrics.com",
    "stripe.com", "paypal.com", "shopify.com", "akamaihd.net",
    "booking.com", "tripadvisor.com", "expedia.com", "airbnb.com", "yelp.com",
    "ebay.com", "etsy.com", "spotify.com", "netflix.com", "coinbase.com",
    "binance.com", "kraken.com", "twitch.tv", "patreon.com", "wix.com",
    "squarespace.com", "amazon.com", "adobe.io", "notion.so", "figma.com",
}

FILE_EXT_FAKE_TLDS = {
    "exe", "dll", "sys", "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "js", "jse", "wsf",
    "hta", "msi", "msp", "scr", "pif", "com", "lnk", "jar", "py", "pyc", "pl", "rb", "sh",
    "elf", "bin", "dat", "tmp", "log", "txt", "csv", "json", "xml", "yml", "yaml", "ini",
    "cfg", "conf", "reg", "inf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "pdf", "rtf",
    "zip", "rar", "7z", "tar", "gz", "bz2", "xz", "iso", "img", "vhd", "vhdx", "jpg", "jpeg",
    "png", "gif", "svg", "webp", "ico", "bmp", "mp3", "mp4", "avi", "mov", "wav", "php",
    "asp", "aspx", "jsp", "html", "htm", "css", "scss", "map", "woff", "woff2", "ttf",
    "eot", "db", "sql", "sqlite", "bak", "old", "new", "orig", "lock", "md", "enc", "locked",
    "cry", "crypt",
}

AMBIGUOUS_GROUPS = {
    "play", "black", "inc", "lock", "hive", "fog", "lynx", "dawn", "storm", "ghost",
    "alpha", "delta", "zero", "void", "dark", "night", "shadow", "cross", "space",
    "nova", "star", "gold", "red", "blue", "white", "orange", "green", "hunter", "wolf",
    "fox", "bear", "lion", "tiger", "dragon", "cobra", "viper", "hawk", "eagle", "raven",
    "crow", "shark", "whale", "snake", "spider", "bug", "ant", "bee", "fly", "code",
    "data", "leak", "leaks", "team", "group", "cyber", "hack", "safe", "trust", "fast",
    "best", "good", "next", "open", "free", "root", "core", "base", "edge", "link",
    "sync", "flow", "wave", "pulse", "spark", "flame", "fire", "ice", "wind", "rain",
    "snow", "rock", "iron", "steel", "silver", "coin", "cash", "bank", "pay", "card",
    "time", "life", "mind", "word", "book", "mail", "news", "post", "page", "site",
    "host", "port", "node", "grid", "mesh", "cube", "ring", "gate", "wall", "lockbit",
    "everest", "cactus", "medusa", "babuk", "knight", "agenda", "cicada", "eclipse",
    "falcon", "helix", "titan", "atlas", "chaos", "karma", "orbit", "prism", "quest",
    "shell", "surge", "torch", "ultra", "venom", "donut", "money", "world", "royal",
    "noble", "elite", "prime", "omega", "sigma", "nexus", "axiom", "underground",
}

UNAMBIGUOUS_RANSOMWARE = {
    "lockbit", "lockbit3", "lockbit 3.0", "lockbit black", "lockbit green", "alphv",
    "blackcat", "cl0p", "clop", "akira", "qilin", "rhysida", "ransomhub", "blackbasta",
    "black basta", "blacksuit", "bianlian", "monti", "hunters international", "8base",
    "medusalocker", "conti", "ryuk", "revil", "sodinokibi", "darkside", "avaddon",
    "ragnar locker", "egregor", "maze", "doppelpaymer", "grief", "pysa", "snatch",
    "trigona", "nokoyawa", "vice society", "malaslocker", "karakurt", "lorenz",
    "noescape", "akira ransomware", "hellcat", "embargo", "fog ransomware",
    "play ransomware", "inc ransom", "incransom", "termite", "brain cipher",
    "funksec", "safepay", "sarcoma", "babuk2", "cicada3301", "interlock", "shrinklocker",
    "kasseika", "mallox", "phobos", "dharma", "makop", "stop/djvu", "wannacry", "notpetya",
    "cryptolocker", "cerber", "gandcrab", "netwalker", "babuk", "cactus ransomware",
    "dragonforce", "meowel", "killsec", "arcusmedia", "dispossessor", "abyss",
    "ra world", "raworld", "ransomexx", "cuba ransomware", "hive ransomware",
    "royal ransomware", "blackbyte", "daixin", "nightspire", "anubis",
    "krybit", "chaos ransomware", "threeam", "3am", "vanhelsing",
    "direwolf", "the gentlemen", "warlock", "nova ransomware", "clop ransomware",
}

# Non-ransomware threat actors: APTs, nation-state clusters, cybercrime, breach & hacktivist groups
THREAT_ACTORS_LIST = [
    "Lazarus Group", "Lazarus", "Kimsuky", "APT38", "Andariel", "BlueNoroff", "Moonstone Sleet",
    "Famous Chollima", "APT28", "Fancy Bear", "Forest Blizzard", "APT29", "Cozy Bear",
    "Midnight Blizzard", "Turla", "Sandworm", "Seashell Blizzard", "Gamaredon", "Star Blizzard",
    "APT31", "APT40", "APT41", "APT10", "APT27", "APT3", "APT1", "APT15", "APT34", "APT35",
    "APT36", "APT37", "APT39", "APT42", "APT45", "Volt Typhoon", "Salt Typhoon", "Silk Typhoon",
    "Flax Typhoon", "Velvet Ant", "Charcoal Typhoon", "Mustang Panda", "Bronze President",
    "MuddyWater", "OilRig", "Charming Kitten", "Mint Sandstorm", "Peach Sandstorm",
    "Agrius", "Scattered Spider", "Octo Tempest", "UNC3944", "Lapsus$", "ShinyHunters",
    "IntelBroker", "SiegedSec", "GhostSec", "KillNet", "NoName057", "CyberAv3ngers",
    "Anonymous Sudan", "DragonBreath", "FIN7", "FIN8", "FIN11", "FIN12", "FIN13", "TA505",
    "TA547", "TA558", "TA577", "TA578", "TA453", "TA456", "TA459", "Evil Corp", "Indrik Spider",
    "Wizard Spider", "Silent Librarian", "SideWinder", "Transparent Tribe", "Earth Lusca",
    "Earth Krahang", "Earth Preta", "ToddyCat", "RedGolf", "Silver Fox", "CoralRaider",
    "UAT-5394", "UNC5537", "UNC4841", "UNC5221", "UNC5174", "UNC3886", "UNC2891",
    "Storm-0558", "Storm-0940", "Storm-1152", "Storm-1811", "Storm-2049", "Storm-2460",
    "Vice Society", "Karakurt", "BianLian", "Hunters International", "RansomHub",
    "Void Banshee", "Water Curupira", "Water Gamayun", "Water Plouton", "Cotton Sandstorm",
    "Pink Sandstorm", "Crimson Sandstorm", "Vanilla Tempest", "Octo Tempest", "Oktapus",
    "Sp1d3r", "0ktapus", "Gold Southfield", "Gold Melody", "Magecart", "TeamTNT", "Kinsing",
    "BlueBravo", "NobleBaron", "Callisto", "Coldriver", "Star Blizzard", "UAC-0050", "UAC-0099",
    "UAC-0006", "UAC-0184", "RomCom", "Winter Vivern", "Ember Bear", "Cadet Blizzard",
    "Saint Bear", "Hafnium", "Nobelium", "Zirconium", "Phosphorus", "Strontium", "Kamil",
    "RansomEXX", "Everest", "BlackSuit", "The Gentlemen", "N0n", "Booba Project",
    "Crypto24", "Qilin", "Akira", "Cl0p", "Clop", "Play", "LockBit", "Rhysida", "Medusa",
    "INC Ransom", "DragonForce", "Fog", "Lynx", "Interlock", "SafePay", "FunkSec", "KillSec",
    "Sarcoma", "Embargo", "Brain Cipher", "Termite", "Hellcat", "Babuk", "Cicada3301",
    "8Base", "Black Basta", "BlackCat", "ALPHV", "Shiny Hunters", "BreachForums",
    "Archetyp", "Dread", "Xenon", "Slick", "RedCurl", "Operation Triangulation",
]

MALWARE_LIST = [
    "Lumma Stealer", "LummaC2", "Vidar", "RedLine", "RedLine Stealer", "Raccoon Stealer",
    "StealC", "RisePro", "Rhadamanthys", "MedusaStealer", "Atomic Stealer", "AMOS",
    "AsyncRAT", "Remcos", "Remcos RAT", "Warzone RAT", "XWorm", "VenomRAT", "NjRAT",
    "DcRAT", "DarkComet", "QuasarRAT", "Gh0st RAT", "PlugX", "ShadowPad", "PoisonIvy",
    "IcedID", "Pikabot", "Latrodectus", "Bumblebee", "QakBot", "QBot", "Emotet",
    "TrickBot", "BazarLoader", "DarkGate", "Amadey", "SmokeLoader", "HijackLoader",
    "IDAT Loader", "Gootloader", "SocGholish", "ClearFake", "ClickFix", "SystemBC",
    "TrueBot", "Raspberry Robin", "StrelaStealer", "Agent Tesla", "FormBook", "Snake Keylogger",
    "HawkEye", "MassLogger", "LokiBot", "GuLoader", "DBatLoader", "Zloader",
    "Ursnif", "Gozi", "Dridex", "DanaBot", "Matanbuchus", "Koadic", "NetSupport RAT",
    "BeaverTail", "InvisibleFerret", "OtterCookie", "KandyKorn", "BPFDoor", "Mirai",
    "Gafgyt", "XMRig", "CoinMiner", "HermeticWiper", "AcidRain", "Industroyer",
    "BlackEnergy", "BLINDINGCAN", "Anacron", "Meduza", "Acreed",
    "Mars Stealer", "Aurora Stealer", "WhiteSnake", "Phemedrone", "MetaStealer",
    "MacStealer", "Banshee Stealer", "Poseidon Stealer", "Odyssey Stealer",
    "CaddyWiper", "WhisperGate", "ValleyRAT", "CoralRaider", "EncryptHub",
    "Fickle Stealer", "Mystic Stealer", "Katz Stealer", "Salty2FA", "Tycoon 2FA",
    "EvilProxy", "Modlishka", "Muraena", "Darcula", "Lumma",
    "WannaCry", "NotPetya", "BadRabbit", "LockBit", "BlackCat", "ALPHV",
    "RansomHub", "Akira", "Qilin", "Rhysida", "Black Basta", "BlackSuit",
    "Interlock", "Cicada3301", "DragonForce", "INC Ransom", "BianLian",
    "SafePay", "FunkSec", "KillSec", "Sarcoma", "Embargo", "Brain Cipher",
    "Termite", "Hellcat", "Babuk", "Kasseika", "Mallox", "Phobos", "Dharma",
    "VanHelsing", "BlackByte", "Daixin", "ThreeAM",
]

TOOLS_LIST = [
    "Artemis", "ARTEX", "Cobalt Strike", "Sliver", "Brute Ratel", "BRC4", "Havoc", "Mythic",
    "Metasploit", "Meterpreter", "Empire", "Covenant", "PoshC2", "NimPlant", "Adaptix",
    "AdaptixC2", "Villain", "DeimosC2", "Nighthawk", "Outflank", "SilentTrinity",
    "Mimikatz", "Rubeus", "BloodHound", "SharpHound", "AzureHound", "Impacket",
    "CrackMapExec", "NetExec", "Certipy", "ADExplorer", "ADFind", "PingCastle",
    "PurpleKnight", "Seatbelt", "SharpView", "SharpDPAPI", "SharpKatz", "LaZagne",
    "SafetyKatz", "Nanodump", "ProcDump", "Mimipenguin", "Pypykatz",
    "Chisel", "Ligolo-ng", "Ligolo", "Ngrok", "Cloudflared", "Cloudflare Tunnel",
    "FRP", "Fast Reverse Proxy", "Plink", "PuTTY", "SSH Tunnel", "Stowaway", "Gost",
    "AnyDesk", "ScreenConnect", "ConnectWise", "Splashtop", "RustDesk", "TeamViewer",
    "MeshCentral", "TacticalRMM", "SimpleHelp", "Atera", "NinjaOne", "Supremo",
    "UltraVNC", "TightVNC", "Action1", "PDQ Deploy", "Radmin", "Zoho Assist", "GotoAssist",
    "Rclone", "WinSCP", "MegaSync", "MEGAcmd", "FileZilla",
    "PsExec", "PaExec", "WMIExec", "SMBExec", "AtExec", "Evil-WinRM", "WinRM",
    "PowerShell", "Certutil", "Bitsadmin", "Mshta", "Rundll32", "Regsvr32", "WMIC",
    "Msiexec", "InstallUtil", "Cscript", "Wscript", "Robocopy", "VSSAdmin", "BCDedit",
    "DiskShadow", "Nltest", "Netscan", "Advanced IP Scanner", "SoftPerfect",
    "Masscan", "Nmap", "Nuclei", "Shodan", "Censys", "FOFA", "Sqlmap", "Burp Suite",
    "Hydra", "Hashcat", "John the Ripper", "Gobuster", "Feroxbuster", "Ffuf", "Subfinder",
    "Process Hacker", "System Informer", "GMER", "PC Hunter", "HRSword", "Defender Control",
    "IObit Unlocker", "TrueSightKiller", "EDRSandblast", "Backstab", "AuKill", "BYOVD",
    "SharpBypassUAC", "WinPEAS", "LinPEAS", "PowerView", "PowerUp", "Invoke-Obfuscation",
    "Donut", "ScareCrow", "Nimcrypt", "7-Zip", "WinRAR", "Curl", "Wget", "Rsync",
    "Socat", "Netcat", "Ncat", "OpenSSH", "Tailscale", "ZeroTier", "WireGuard", "OpenVPN",
    "Tor", "ProxyChains", "Proxifier", "SoftEther", "Wevtutil", "Wireshark",
]

SKIP_VICTIM_WORDS = {
    "company", "group", "services", "solutions", "holdings", "international",
    "corporation", "enterprise", "enterprises", "network", "networks", "systems",
    "global", "national", "united", "federal", "state", "city", "county", "school",
    "university", "college", "hospital", "health", "medical", "clinic", "dental",
    "bank", "credit", "union", "capital", "financial", "insurance", "partners",
    "capital group", "new announcement", "microsoft", "google", "apple", "amazon",
    "oracle", "cisco", "adobe", "vmware", "meta", "twitter", "linkedin", "youtube",
    "facebook", "wordpress", "windows", "linux", "android", "iphone", "chrome",
    "firefox", "outlook", "office", "sharepoint", "exchange", "fortinet", "citrix",
    "ivanti", "palo alto", "crowdstrike", "sentinelone", "cloudflare", "github",
    "gitlab", "docker", "kubernetes", "python", "java", "node", "react", "sonicwall",
    "sap", "salesforce", "servicenow", "snowflake", "okta", "slack", "zoom", "teams",
    "atlassian", "jira", "confluence", "moveit", "esxi", "apache", "nginx", "drupal",
    "joomla", "magento", "shopify", "stripe", "paypal", "visa", "mastercard", "fedex",
    "ups", "dhl", "boeing", "airbus",
}


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ensure_data_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def write_json_atomic(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def record_stage_status(stage_id: str, ok: bool, count: int, duration_ms: int, message: str = "") -> None:
    ensure_data_dir()
    status_path = STAGE_FILES["status"]
    cur = read_json(status_path, {"stages": {}})
    if not isinstance(cur, dict):
        cur = {"stages": {}}
    stages = cur.setdefault("stages", {})
    stages[stage_id] = {
        "lastRun": now_iso(),
        "ok": ok,
        "count": count,
        "durationMs": duration_ms,
        "message": message[:300],
    }
    cur["updatedAt"] = now_iso()
    write_json_atomic(status_path, cur)


def is_safe_public_url(url: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        host = (parsed.hostname or "").strip().lower()
        if not host or host in ("localhost", "localhost.localdomain"):
            return False
        try:
            return ipaddress.ip_address(host).is_global
        except ValueError:
            pass
        infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
        if not infos:
            return False
        return all(ipaddress.ip_address(info[4][0]).is_global for info in infos)
    except Exception:
        return False


def fetch_url_bytes(url: str, max_bytes: int, timeout: int = FETCH_TIMEOUT) -> bytes:
    if not is_safe_public_url(url):
        raise ValueError(f"Blocked non-public URL: {url}")
    ctx = ssl.create_default_context()
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        final_url = resp.geturl()
        if final_url != url and not is_safe_public_url(final_url):
            raise ValueError(f"Blocked redirect to non-public URL: {final_url}")
        chunks = []
        total = 0
        while True:
            chunk = resp.read(65536)
            if not chunk:
                break
            chunks.append(chunk)
            total += len(chunk)
            if total >= max_bytes:
                break
        return b"".join(chunks)


class ReadableTextExtractor(HTMLParser):
    SKIP_TAGS = {"script", "style", "noscript", "svg", "nav", "footer", "aside", "form", "iframe", "button", "select"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.skip_depth = 0
        self.in_main = 0
        self.parts: list[str] = []
        self.main_parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self.skip_depth += 1
            return
        if t in ("article", "main"):
            self.in_main += 1
        if t in ("p", "br", "li", "h1", "h2", "h3", "h4", "tr", "div", "pre", "code"):
            if self.skip_depth == 0:
                self.parts.append("\n")
                if self.in_main > 0:
                    self.main_parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS and self.skip_depth > 0:
            self.skip_depth -= 1
            return
        if t in ("article", "main") and self.in_main > 0:
            self.in_main -= 1
        if t in ("p", "li", "h1", "h2", "h3", "h4", "tr", "pre"):
            if self.skip_depth == 0:
                self.parts.append("\n")
                if self.in_main > 0:
                    self.main_parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self.skip_depth == 0:
            self.parts.append(data)
            if self.in_main > 0:
                self.main_parts.append(data)

    def get_text(self) -> str:
        raw = "".join(self.main_parts) if len("".join(self.main_parts).strip()) >= 600 else "".join(self.parts)
        raw = html.unescape(raw)
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in raw.splitlines()]
        return "\n".join(ln for ln in lines if ln)


def html_to_text(raw_html: str) -> str:
    parser = ReadableTextExtractor()
    try:
        parser.feed(raw_html)
        parser.close()
    except Exception:
        cleaned = re.sub(r"(?is)<(script|style|noscript|svg).*?>.*?</\1>", " ", raw_html)
        cleaned = re.sub(r"<[^>]+>", " ", cleaned)
        return re.sub(r"\s+", " ", html.unescape(cleaned)).strip()
    return parser.get_text()


def parse_date(raw: str) -> str:
    if not raw:
        return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    s = raw.strip()
    try:
        return parsedate_to_datetime(s).astimezone(dt.timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        pass
    m = re.match(r"(\d{4}-\d{2}-\d{2})", s)
    return m.group(1) if m else dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


def refang(text: str) -> str:
    s = text
    s = re.sub(r"\bhxxps?://", lambda m: "https://" if "s" in m.group(0).lower() else "http://", s, flags=re.I)
    s = re.sub(r"\bhttpx://", "http://", s, flags=re.I)
    s = re.sub(r"\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\[\s*dot\s*\]", ".", s, flags=re.I)
    s = re.sub(r"\[\s*:\s*\]", ":", s)
    s = re.sub(r"\[\s*@\s*\]|\(\s*@\s*\)|\[\s*at\s*\]", "@", s, flags=re.I)
    return s


def root_host(url: str) -> str:
    try:
        h = (urllib.parse.urlparse(url).hostname or "").lower()
        return h[4:] if h.startswith("www.") else h
    except Exception:
        return ""


def is_benign_domain(domain: str, article_host: str = "") -> bool:
    d = domain.lower().strip(".")
    if not d:
        return True
    if article_host and (d == article_host or d.endswith("." + article_host)):
        return True
    return any(d == b or d.endswith("." + b) for b in BENIGN_DOMAINS)


def has_mixed_hex(val: str) -> bool:
    return bool(re.search(r"[0-9]", val) and re.search(r"[a-fA-F]", val))


def norm_company_name(s: str) -> str:
    t = str(s or "").lower()
    t = re.sub(r"\b(inc|llc|ltd|corp|corporation|company|co|plc|gmbh|sa|ag|bv|nv|pty)\b\.?", "", t)
    return re.sub(r"[^a-z0-9]", "", t)


def load_snapshot_index() -> tuple[list[str], dict[str, list[dict[str, str]]], dict[str, dict[str, str]]]:
    if not SNAPSHOT_PATH.exists():
        return [], {}, {}
    with gzip.open(SNAPSHOT_PATH, "rt", encoding="utf-8") as f:
        s = json.load(f)

    gnames = [str(g[0]).strip() for g in s.get("groups", []) if g and g[0]]
    countries = s.get("countries", [])
    sectors = s.get("sectors", [])
    vgnames = s.get("gnames", [])

    by_domain: dict[str, list[dict[str, str]]] = {}
    by_norm: dict[str, dict[str, str]] = {}

    for r in s.get("v", []):
        title = str(r[0] or "").strip()
        if len(title) < 4 or "*" in title or title.lower() in SKIP_VICTIM_WORDS:
            continue
        gn = str(vgnames[r[1]] or "") if isinstance(r[1], int) and r[1] < len(vgnames) else ""
        date = str(r[2] or "")[:10]
        cc = str(countries[r[3]] or "") if isinstance(r[3], int) and r[3] < len(countries) else ""
        sec = str(sectors[r[4]] or "") if isinstance(r[4], int) and r[4] < len(sectors) else ""
        web = str(r[7] or "").strip().lower()
        web = re.sub(r"^https?://", "", web).split("/")[0]
        if web.startswith("www."):
            web = web[4:]
        rec = {"title": title, "group": gn, "date": date, "country": cc, "sector": sec, "website": web}

        key = norm_company_name(title)
        if len(key) >= 5 and key not in SKIP_VICTIM_WORDS and key not in by_norm:
            by_norm[key] = rec
        if web and "." in web and len(web) >= 7 and not is_benign_domain(web):
            by_domain.setdefault(web, [])
            if len(by_domain[web]) < 3:
                by_domain[web].append(rec)

    return gnames, by_domain, by_norm
