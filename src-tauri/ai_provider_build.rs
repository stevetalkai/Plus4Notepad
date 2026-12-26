// Stamp each executable's build, rather than its installation or first launch.
pub fn generate() {
    println!("cargo:rerun-if-env-changed=SOURCE_DATE_EPOCH");
    let timestamp = std::env::var("SOURCE_DATE_EPOCH")
        .ok()
        .and_then(|value| value.parse::<u64>().ok())
        .filter(|value| *value > 0)
        .unwrap_or_else(|| {
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("build time precedes Unix epoch")
                .as_secs()
        });
    println!("cargo:rustc-env=NOTEPAD_AI_BUILD_TIMESTAMP={timestamp}");
}
