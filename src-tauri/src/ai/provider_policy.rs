//! Fixed main AIProviderMenuPolicy (904548bb). Suggestions expand after seven
//! days; this policy never rejects a custom/saved provider or rewrites a key.
use super::catalog::{sanitize_base_url, Provider, DEFAULT_BASE_URL, DEFAULT_MODEL, KNOWN};
use serde::Serialize;
use std::{sync::OnceLock, time::SystemTime};

const INITIAL_PERIOD: u64 = 7 * 24 * 60 * 60;
const INITIAL_PROVIDERS: [Provider; 2] = [Provider::DeepSeek, Provider::Zhipu];
static EXECUTABLE_BUILD: OnceLock<Option<u64>> = OnceLock::new();

pub fn set_build_timestamp(value: Option<&str>) {
    let _ = EXECUTABLE_BUILD.set(parse_timestamp(value));
}

fn parse_timestamp(value: Option<&str>) -> Option<u64> {
    value?.parse().ok().filter(|value| *value > 0)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderPolicy {
    // Milliseconds for the renderer's one-shot refresh; absent means initial.
    all_providers_available_at: Option<u64>,
    pub default_base_url: &'static str,
    pub default_model: &'static str,
    pub show_open_ai_key: bool,
}

impl ProviderPolicy {
    pub(crate) fn current() -> Self {
        let build = *EXECUTABLE_BUILD
            .get_or_init(|| parse_timestamp(option_env!("NOTEPAD_AI_BUILD_TIMESTAMP")));
        let now = SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        Self::at(build, now)
    }

    fn at(build: Option<u64>, now: u64) -> Self {
        let deadline = build
            .filter(|value| *value > 0)
            .and_then(|value| value.checked_add(INITIAL_PERIOD))
            .filter(|value| value.checked_mul(1000).is_some());
        let expanded = deadline.is_some_and(|deadline| now >= deadline);
        Self {
            all_providers_available_at: deadline.map(|value| value * 1000),
            default_base_url: if expanded {
                DEFAULT_BASE_URL
            } else {
                "https://api.deepseek.com"
            },
            default_model: if expanded {
                DEFAULT_MODEL
            } else {
                "deepseek-v4-flash"
            },
            show_open_ai_key: expanded,
        }
    }

    pub(crate) fn providers(&self) -> &'static [Provider] {
        if self.show_open_ai_key {
            &KNOWN
        } else {
            &INITIAL_PROVIDERS
        }
    }

    pub(crate) fn initial_configuration(
        &self,
        saved_url: Option<&str>,
        saved_model: Option<&str>,
        has_key: bool,
    ) -> (String, String) {
        if saved_url.is_none() && saved_model.is_none() && !has_key {
            return (self.default_base_url.into(), self.default_model.into());
        }
        // Old key-only/model-only settings implicitly used OpenAI.
        let url = sanitize_base_url(saved_url.unwrap_or(DEFAULT_BASE_URL));
        let provider = Provider::detect(&url);
        let fallback = match provider {
            Provider::OpenAi | Provider::Unknown => DEFAULT_MODEL,
            _ => provider
                .recommended_models()
                .first()
                .copied()
                .unwrap_or(self.default_model),
        };
        (url, saved_model.unwrap_or(fallback).into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seven_day_boundary_and_invalid_metadata_match_main() {
        let build = 1_700_000_000;
        for stamp in [None, Some(0), Some(u64::MAX)] {
            assert_eq!(
                ProviderPolicy::at(stamp, u64::MAX).providers(),
                INITIAL_PROVIDERS
            );
        }
        assert_eq!(parse_timestamp(Some("NaN")), None);
        assert_eq!(
            ProviderPolicy::at(Some(build), build - 1).providers(),
            INITIAL_PROVIDERS
        );
        assert_eq!(
            ProviderPolicy::at(Some(build), build + INITIAL_PERIOD - 1).providers(),
            INITIAL_PROVIDERS
        );
        let expanded = ProviderPolicy::at(Some(build), build + INITIAL_PERIOD);
        assert_eq!(expanded.providers(), KNOWN);
        assert_eq!(expanded.default_base_url, DEFAULT_BASE_URL);
        assert_eq!(expanded.default_model, DEFAULT_MODEL);
        assert_eq!(
            expanded.all_providers_available_at,
            Some((build + INITIAL_PERIOD) * 1000)
        );
    }

    #[test]
    fn fresh_defaults_change_but_legacy_and_explicit_configuration_do_not() {
        let initial = ProviderPolicy::at(Some(100), 100);
        let expanded = ProviderPolicy::at(Some(100), 100 + INITIAL_PERIOD);
        assert_eq!(
            initial.initial_configuration(None, None, false),
            (
                "https://api.deepseek.com".into(),
                "deepseek-v4-flash".into()
            )
        );
        for policy in [initial, expanded] {
            assert_eq!(
                policy.initial_configuration(None, None, true),
                (DEFAULT_BASE_URL.into(), DEFAULT_MODEL.into())
            );
            assert_eq!(
                policy.initial_configuration(None, Some("old-model"), false),
                (DEFAULT_BASE_URL.into(), "old-model".into())
            );
            assert_eq!(
                policy.initial_configuration(
                    Some("http://localhost:11434/v1"),
                    Some("local"),
                    true
                ),
                ("http://localhost:11434/v1".into(), "local".into())
            );
            assert_eq!(
                policy
                    .initial_configuration(Some("https://api.deepseek.com"), None, true)
                    .1,
                "deepseek-v4-flash"
            );
        }
    }
}
