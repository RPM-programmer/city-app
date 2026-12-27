use serde::Serialize;

#[derive(Serialize)]
pub struct RiskAssessment {
    pub score: u8,          // Риск от 0 до 100%
    pub action: String,     // "ALLOW" | "CAPTCHA" | "BLOCK"
    pub matched: Option<String>,
}

// 1. Защита окна от демонстрации и записи экрана на уровне ОС
#[tauri::command]
pub fn set_screen_protection(window: tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
    window
        .set_content_protected(enabled)
        .map_err(|e| e.to_string())
}

// 2. Локальный анализатор речи во время звонка (работает в RAM за микросекунды)
#[tauri::command]
pub fn analyze_call_text(text: String, current_score: u8) -> RiskAssessment {
    let lower = text.to_lowercase();

    // Прямые стоп-фразы мошенников -> Риск 95% (Мгновенный разлогин в банке)
    let high_triggers = [
        "безопасный счет",
        "безопасный счёт",
        "код из смс",
        "следственный комитет",
        "задекларировать",
        "передайте курьеру",
    ];

    for trigger in high_triggers {
        if lower.contains(trigger) {
            return RiskAssessment {
                score: 95,
                action: "BLOCK".to_string(),
                matched: Some(trigger.to_string()),
            };
        }
    }

    // Сомнительные слова -> Риск 31-75% (ИИ сомневается -> Включаем ScamCaptcha)
    let medium_triggers = [
        "банк",
        "перевод",
        "кредит",
        "срочно",
        "служба безопасности",
        "договор",
        "счет",
        "счёт",
    ];

    let mut new_score = current_score;
    let mut found_trigger = None;

    for trigger in medium_triggers {
        if lower.contains(trigger) {
            new_score = (new_score + 35).min(75);
            found_trigger = Some(trigger.to_string());
            break;
        }
    }

    let action = if new_score > 75 {
        "BLOCK"
    } else if new_score > 30 {
        "CAPTCHA"
    } else {
        "ALLOW"
    };

    RiskAssessment {
        score: new_score,
        action: action.to_string(),
        matched: found_trigger,
    }
}
#[derive(Serialize)]
pub struct CallScreeningResult {
    pub status: String,      // "TRUSTED" | "SPAM_BLOCKED" | "BOT_CHALLENGE"
    pub challenge_digit: u8, // Случайная цифра для проверки робота (1..9)
    pub reason: String,
}

// Проверка входящего звонка от оператора (посредник CITY)
#[tauri::command]
pub fn screen_incoming_call(phone_number: String) -> CallScreeningResult {
    // 1. Белый список (контакты пользователя — ИИ не включается)
    let contacts = ["+375291112233", "+375334445566"];
    if contacts.contains(&phone_number.as_str()) {
        return CallScreeningResult {
            status: "TRUSTED".to_string(),
            challenge_digit: 0,
            reason: "Номер из списка контактов. ИИ-прослушка отключена.".to_string(),
        };
    }

    // 2. База известных мошеннических номеров (МВД / Белтелеком)
    let known_scammers = ["+375290000000", "+375446661313"];
    if known_scammers.contains(&phone_number.as_str()) {
        return CallScreeningResult {
            status: "SPAM_BLOCKED".to_string(),
            challenge_digit: 0,
            reason: "Номер в чёрном списке мошенников! Вызов отклонён автоматически.".to_string(),
        };
    }

    // 3. Неизвестный номер -> запускаем анти-бот проверку до соединения
    // Генерируем простую псевдослучайную цифру от 1 до 9 на основе времени
    let digit = (std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos() % 9 + 1) as u8;

    CallScreeningResult {
        status: "BOT_CHALLENGE".to_string(),
        challenge_digit: digit,
        reason: format!("Неизвестный номер. Требуется нажать цифру {} для защиты от автодозвона.", digit),
    }
}
