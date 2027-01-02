<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Install all current features. Existing sites add new features on first use.
// Scope keys use exactly the same character set as fit_users.id.
function fit_mysql_feature_definitions(): array
{
    $member = 'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin';
    $hash = 'CHAR(64) CHARACTER SET ascii COLLATE ascii_bin';
    $sealed = 'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin';
    require_once __DIR__.'/fitness-shop.php';
    require_once __DIR__.'/fitness-schedule.php';
    require_once __DIR__.'/fitness-clients.php';
    require_once __DIR__.'/fitness-food.php';
    require_once __DIR__.'/fitness-nutrition29.php';
    require_once __DIR__.'/fitness-partners30.php';
    return fit_role_definitions() + fit_shop_definitions() + fit_schedule_definitions() + fit_clients_definitions() + fit_food_definitions() + fit_nutrition_defs29() + fit_partner_defs30() + [
        'fit_learning32' => "
            owner $member NOT NULL, category VARCHAR(24) NOT NULL, revision BIGINT NOT NULL,
            enabled INTEGER NOT NULL, content $sealed NOT NULL, PRIMARY KEY(owner,category),
            FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE",
        'fitness_journal' => "
            owner $member NOT NULL, collection VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            version BIGINT UNSIGNED NOT NULL, content $sealed NOT NULL, modified BIGINT UNSIGNED NOT NULL,
            PRIMARY KEY (owner,collection),
            FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE CASCADE",
        'fit_body' => "
            owner $member NOT NULL PRIMARY KEY,
            revision BIGINT UNSIGNED NOT NULL, profile $sealed NOT NULL,
            FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE CASCADE",
        'fit_body_entries' => "
            rowid BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            owner $member NOT NULL, id $member NOT NULL,
            created BIGINT UNSIGNED NOT NULL, `record` $sealed NOT NULL,
            UNIQUE KEY fit_body_key (owner,id),
            KEY fit_body_date (owner,created,rowid),
            FOREIGN KEY (owner) REFERENCES fit_body (owner) ON DELETE CASCADE",
        'fit_body_views' => "
            owner $member NOT NULL, entry $member NOT NULL,
            angle TINYINT UNSIGNED NOT NULL CHECK (angle BETWEEN 0 AND 7),
            bytes INT UNSIGNED NOT NULL, image $sealed NOT NULL,
            PRIMARY KEY (owner,entry,angle),
            FOREIGN KEY (owner,entry) REFERENCES fit_body_entries (owner,id) ON DELETE CASCADE",
        'fitness_ai_policy' => "
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY CHECK (id=1),
            provider VARCHAR(16) NOT NULL DEFAULT 'off',
            site_cap SMALLINT UNSIGNED NOT NULL DEFAULT 20,
            user_cap SMALLINT UNSIGNED NOT NULL DEFAULT 3",
        'fitness_ai_providers' => "
            provider VARCHAR(16) NOT NULL PRIMARY KEY, model VARCHAR(90) NOT NULL,
            sealed TEXT CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            revision CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            checked BIGINT UNSIGNED NOT NULL DEFAULT 0",
        'fitness_ai_attempts' => "
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            `member` $member NOT NULL, sent BIGINT UNSIGNED NOT NULL,
            category VARCHAR(16) NOT NULL, provider VARCHAR(16) NOT NULL,
            completed TINYINT UNSIGNED NOT NULL DEFAULT 0,
            KEY fit_ai_time (sent,category)",
        'fit_report_optin' => "
            owner $member NOT NULL PRIMARY KEY, binding $hash NOT NULL,
            approval $hash NOT NULL, started BIGINT UNSIGNED NOT NULL,
            FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE CASCADE",
        // Phone links belong to a temporary browser session, including guests.
        'fit_pair17' => "
            id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
            owner $hash NOT NULL, invite $hash NOT NULL, expires BIGINT UNSIGNED NOT NULL,
            offer $sealed NOT NULL, answer $sealed, guest $hash, code VARCHAR(6),
            motion TINYINT UNSIGNED NOT NULL DEFAULT 0, approved TINYINT UNSIGNED NOT NULL DEFAULT 0,
            seen BIGINT UNSIGNED NOT NULL DEFAULT 0, seq INT UNSIGNED NOT NULL DEFAULT 0,
            packet TEXT CHARACTER SET ascii COLLATE ascii_bin,
            KEY fit_pair17_time (expires), KEY fit_pair17_owner (owner)"
    ];
}
function fit_mysql_feature_names(): array
{
    return array_keys(fit_mysql_feature_definitions());
}
function fit_mysql_features(PDO $db): void
{
    foreach (fit_mysql_feature_definitions() as $name=>$cols) {
        $db->exec("CREATE TABLE IF NOT EXISTS `$name` ($cols)
            ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
    // Retrying an interrupted install preserves existing settings.
    $db->exec('INSERT INTO fitness_ai_policy (id) VALUES (1) ON DUPLICATE KEY UPDATE id=1');
}
