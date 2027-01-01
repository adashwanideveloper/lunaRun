/// Commands the webview may call. Declaring them here makes Tauri generate one permission per
/// command (`allow-<name>`), so `capabilities/default.json` grants exactly these and nothing else.
const COMMANDS: &[&str] = &[
    "app_info",
    "jobs_list",
    "job_cancel",
    "runtimes_available",
    "runtimes_installed",
    "registry_refresh",
    "runtime_install",
    "runtime_uninstall",
    "runtime_usage",
    "services_list",
    "services_leftovers",
    "service_start",
    "service_stop",
    "service_restart",
    "service_port_reassign",
    "service_logs",
    "service_adopt",
    "service_stop_leftover",
    "projects_list",
    "project_get",
    "project_add",
    "project_detect",
    "project_update",
    "project_remove",
    "sites_list",
    "sites_sync",
    "project_start",
    "project_stop",
    "project_open",
    "project_database",
    "project_env_port_preview",
    "project_env_port_apply",
    "project_database_status",
    "project_database_create",
    "database_admin_open",
    "onboarding_get",
    "onboarding_complete",
    "onboarding_check_home",
    "onboarding_choose_home",
    "app_restart",
    "settings_get",
    "settings_set",
    "launch_at_login_get",
    "launch_at_login_set",
    "diagnostics_get",
];

fn main() {
    // Since tauri-build 2.8 the Windows manifest (Common Controls v6, without which a Tauri test executable
    // cannot start) goes into every target, tests included: adding our own would be a duplicate resource.
    let attributes = tauri_build::Attributes::new()
        .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS));
    if let Err(err) = tauri_build::try_build(attributes) {
        eprintln!("tauri build script failed: {err:#}");
        std::process::exit(1);
    }
}
