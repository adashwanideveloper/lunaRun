//! phpMyAdmin for the databases lunaRun runs (FR-SV-10, D-050).
//!
//! It is **not** shipped with lunaRun (D-003): the official archive is downloaded the first time it is asked for,
//! checked against the SHA-256 pinned in `data/phpmyadmin.json`, and unpacked into `LUNA_HOME/tools/phpmyadmin/<version>`.
//! lunaRun serves it with its own Caddy and PHP on `127.0.0.1` only (the Caddyfile answers that name and `localhost` and
//! no other, so a web page cannot reach it through a name of its own), and writes its `config.inc.php`: one server per
//! installed MySQL or MariaDB, signed in as `root` with no password, which is how lunaRun's databases are set up.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use tokio_util::sync::CancellationToken;

use crate::download::Progress;
use crate::error::{ErrorCode, IoResultExt, LunaError, Result};
use crate::extract::{ArchiveFormat, ExtractOptions, ExtractProgress, extract};
use crate::paths::{LunaHome, component};
use crate::runtimes::{FetchRequest, Fetcher};
use crate::state::write_atomic;

/// The name of its site (its access log) and the key of its port.
pub const SITE_NAME: &str = "phpmyadmin";
pub const PORT_KEY: &str = "tool@phpmyadmin";

const RELEASE: &str = include_str!("../data/phpmyadmin.json");

/// The release lunaRun downloads.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Release {
    pub schema: u32,
    pub version: String,
    pub url: String,
    pub sha256: String,
    pub size: u64,
}

/// The pinned release.
///
/// # Errors
/// `INTERNAL` if the file built into lunaRun is damaged.
pub fn bundled_release() -> Result<Release> {
    serde_json::from_str(RELEASE)
        .map_err(|err| LunaError::internal(format!("phpmyadmin.json: {err}")))
}

/// `LUNA_HOME/tools/phpmyadmin/<version>`.
///
/// # Errors
/// `INVALID_PATH` for a version that is not a plain name.
pub fn install_dir(home: &LunaHome, version: &str) -> Result<PathBuf> {
    Ok(home
        .root()
        .join("tools")
        .join("phpmyadmin")
        .join(component(version)?))
}

/// The folder appears only when an unpack finished (it is renamed into place), so its front page means all of it.
pub fn is_installed(dir: &Path) -> bool {
    dir.join("index.php").is_file()
}

/// Download (unless a verified copy is there), check and unpack the release. Does nothing when it is installed.
/// `on_progress` hears `downloading` and `extracting` with bytes.
///
/// # Errors
/// What the download and the unpacking refuse with (`NETWORK`, `CHECKSUM_MISMATCH`, `ARCHIVE_*`, `CANCELLED`), and I/O
/// errors.
pub async fn install(
    home: &LunaHome,
    release: &Release,
    fetch: &Fetcher,
    cancel: &CancellationToken,
    on_progress: impl Fn(&str, u64, Option<u64>) + Send + Sync + Clone + 'static,
) -> Result<PathBuf> {
    let dir = install_dir(home, &release.version)?;
    if is_installed(&dir) {
        return Ok(dir);
    }
    let report = on_progress.clone();
    let archive = fetch(FetchRequest {
        url: release.url.clone(),
        file_name: format!("phpMyAdmin-{}-all-languages.zip", release.version),
        sha256: release.sha256.clone(),
        cancel: cancel.clone(),
        on_progress: Box::new(move |p: Progress| {
            report("downloading", p.bytes_done, p.bytes_total);
        }),
    })
    .await?;

    let staging = dir.with_file_name(format!(".staging-{}", release.version));
    // What an interrupted unpack left behind.
    if staging.exists() {
        home.safe_remove(&staging)?;
    }
    if dir.exists() {
        home.safe_remove(&dir)?;
    }
    let report = on_progress;
    let options = ExtractOptions {
        // Everything is inside one `phpMyAdmin-<version>-all-languages/` folder.
        strip_components: 1,
        ..ExtractOptions::default()
    };
    let unpacked = extract(
        archive,
        staging.clone(),
        ArchiveFormat::Zip,
        options,
        cancel.clone(),
        move |p: ExtractProgress| report("extracting", p.bytes_written, None),
    )
    .await;
    if let Err(err) = unpacked {
        let _ = home.safe_remove(&staging);
        return Err(err);
    }
    if !is_installed(&staging) {
        home.safe_remove(&staging)?;
        return Err(LunaError::new(
            ErrorCode::ArchiveCorrupt,
            "the phpMyAdmin archive has no index.php",
        ));
    }
    fs::rename(&staging, &dir).at_path(&dir)?;
    Ok(dir)
}

/// One database server in phpMyAdmin's list.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Server {
    /// What the list shows: `MySQL 8.4`.
    pub name: String,
    pub port: u16,
}

/// A PHP single-quoted string: only `\` and `'` mean anything inside one.
fn php_string(text: &str) -> String {
    format!("'{}'", text.replace('\\', "\\\\").replace('\'', "\\'"))
}

/// The `config.inc.php` for these servers. Numbers start at 1, as phpMyAdmin's `server=` does.
pub fn render_config(servers: &[Server], temp_dir: &Path) -> String {
    let mut text = String::from(
        "<?php\n// Generated by lunaRun: rewritten every time phpMyAdmin is opened. lunaRun's databases listen on this\n// computer only and `root` has no password.\n$cfg['Servers'] = [];\n",
    );
    for (index, server) in servers.iter().enumerate() {
        text.push_str(&format!(
            "$cfg['Servers'][{}] = [\n    'verbose' => {},\n    'auth_type' => 'config',\n    'host' => '127.0.0.1',\n    'port' => '{}',\n    'user' => 'root',\n    'password' => '',\n    'AllowNoPassword' => true,\n];\n",
            index + 1,
            php_string(&server.name),
            server.port
        ));
    }
    let temp = temp_dir.display().to_string().replace('\\', "/");
    text.push_str(&format!("$cfg['TempDir'] = {};\n", php_string(&temp)));
    // Nothing leaves the computer, and no reminder to set up phpMyAdmin's optional extra tables.
    text.push_str("$cfg['VersionCheck'] = false;\n$cfg['SendErrorReports'] = 'never';\n$cfg['PmaNoRelation_DisableWarning'] = true;\n");
    text
}

/// Write `config.inc.php` into the installed folder, and make the temporary folder it names.
///
/// # Errors
/// I/O errors.
pub fn write_config(home: &LunaHome, dir: &Path, servers: &[Server]) -> Result<()> {
    let temp = home.cache_dir().join("phpmyadmin");
    fs::create_dir_all(&temp).at_path(&temp)?;
    write_atomic(
        &dir.join("config.inc.php"),
        render_config(servers, &temp).as_bytes(),
    )
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used)]

    use super::*;

    #[test]
    fn the_pinned_release_is_the_official_archive_with_a_sha256() {
        let release = bundled_release().unwrap();
        assert_eq!(release.schema, 1);
        assert_eq!(
            release.url,
            format!(
                "https://files.phpmyadmin.net/phpMyAdmin/{v}/phpMyAdmin-{v}-all-languages.zip",
                v = release.version
            )
        );
        assert_eq!(release.sha256.len(), 64);
        assert!(release.sha256.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn the_config_lists_every_server_on_this_computer_and_escapes_its_strings() {
        let servers = [
            Server {
                name: "MySQL 8.4".to_owned(),
                port: 3307,
            },
            Server {
                name: "Ada's \\ MariaDB".to_owned(),
                port: 3308,
            },
        ];
        let text = render_config(&servers, Path::new("data").join("lüna's cache").as_path());

        assert!(text.starts_with("<?php\n"));
        assert!(text.contains("$cfg['Servers'][1] = [\n    'verbose' => 'MySQL 8.4',"));
        assert!(text.contains("'port' => '3307',"));
        assert!(text.contains("$cfg['Servers'][2] = ["));
        assert!(text.contains(r"'Ada\'s \\ MariaDB'"), "{text}");
        assert!(
            text.contains(r"$cfg['TempDir'] = 'data/lüna\'s cache';"),
            "{text}"
        );
        assert!(text.contains("'host' => '127.0.0.1'"));
        assert!(text.contains("$cfg['VersionCheck'] = false;"));
        assert!(
            !text.contains("cookie"),
            "signed in by the config, on this computer only"
        );
    }
}
